#include "Gameplay/VillaPlayerController.h"
#include "Gameplay/VillaCharacter.h"
#include "Gameplay/VillaExplorationHudWidget.h"
#include "Performance/VillaGraphicsSettingsSubsystem.h"
#include "World/VillaArchitectureBuilder.h"
#include "World/VillaDoorActor.h"
#include "World/VillaInteractableProp.h"
#include "World/VillaLightingController.h"
#include "Engine/GameInstance.h"
#include "Engine/LocalPlayer.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "EnhancedInputComponent.h"
#include "EnhancedInputSubsystems.h"
#include "GameFramework/TouchInterface.h"
#include "InputAction.h"
#include "InputCoreTypes.h"
#include "InputMappingContext.h"
#include "InputModifiers.h"
#include "TimerManager.h"

AVillaPlayerController::AVillaPlayerController()
{
	bShowMouseCursor = false;
	bEnableClickEvents = true;
	bEnableTouchEvents = true;
}

void AVillaPlayerController::BeginPlay()
{
	Super::BeginPlay();

	if (!IsLocalController())
	{
		return;
	}

	BuildEnhancedInputAssets();

	if (ULocalPlayer* LP = GetLocalPlayer())
	{
		if (UEnhancedInputLocalPlayerSubsystem* InputSub = LP->GetSubsystem<UEnhancedInputLocalPlayerSubsystem>())
		{
			if (ExplorationMappingContext)
			{
				InputSub->ClearAllMappings();
				InputSub->AddMappingContext(ExplorationMappingContext, 0);
			}
		}
	}

#if PLATFORM_ANDROID || PLATFORM_IOS
	BuildAndroidTouchInterface();
#endif
	CreateAndShowHud();

	// Desktop defaults to mouse-look capture; touch platforms keep touch cursor responsive
#if PLATFORM_ANDROID || PLATFORM_IOS
	SetInputMode(FInputModeGameAndUI());
	bShowMouseCursor = true;
#else
	SetInputMode(FInputModeGameOnly());
	bShowMouseCursor = false;
#endif

	RefreshHudState();
}

void AVillaPlayerController::BuildEnhancedInputAssets()
{
	if (ExplorationMappingContext)
	{
		return;
	}

	ExplorationMappingContext = NewObject<UInputMappingContext>(this, TEXT("IMC_VillaExploration"));

	IA_Move = NewObject<UInputAction>(this, TEXT("IA_Move"));
	IA_Move->ValueType = EInputActionValueType::Axis2D;

	IA_Look = NewObject<UInputAction>(this, TEXT("IA_Look"));
	IA_Look->ValueType = EInputActionValueType::Axis2D;

	IA_Jump = NewObject<UInputAction>(this, TEXT("IA_Jump"));
	IA_Jump->ValueType = EInputActionValueType::Boolean;

	IA_Sprint = NewObject<UInputAction>(this, TEXT("IA_Sprint"));
	IA_Sprint->ValueType = EInputActionValueType::Boolean;

	IA_Interact = NewObject<UInputAction>(this, TEXT("IA_Interact"));
	IA_Interact->ValueType = EInputActionValueType::Boolean;

	IA_ToggleCamera = NewObject<UInputAction>(this, TEXT("IA_ToggleCamera"));
	IA_ToggleCamera->ValueType = EInputActionValueType::Boolean;

	IA_ToggleLighting = NewObject<UInputAction>(this, TEXT("IA_ToggleLighting"));
	IA_ToggleLighting->ValueType = EInputActionValueType::Boolean;

	IA_ReturnEntrance = NewObject<UInputAction>(this, TEXT("IA_ReturnEntrance"));
	IA_ReturnEntrance->ValueType = EInputActionValueType::Boolean;

	IA_CameraZoom = NewObject<UInputAction>(this, TEXT("IA_CameraZoom"));
	IA_CameraZoom->ValueType = EInputActionValueType::Axis1D;

	auto MapMoveKey = [this](const FKey& Key, bool bSwizzleYXZ, bool bNegate)
	{
		FEnhancedActionKeyMapping& Mapping = ExplorationMappingContext->MapKey(IA_Move, Key);
		if (bSwizzleYXZ)
		{
			UInputModifierSwizzleAxis* Swizzle = NewObject<UInputModifierSwizzleAxis>(this);
			Swizzle->Order = EInputAxisSwizzle::YXZ;
			Mapping.Modifiers.Add(Swizzle);
		}
		if (bNegate)
		{
			UInputModifierNegate* Neg = NewObject<UInputModifierNegate>(this);
			Mapping.Modifiers.Add(Neg);
		}
	};

	// WASD + Arrows + Gamepad/Virtual Touch Stick
	MapMoveKey(EKeys::D, false, false);
	MapMoveKey(EKeys::Right, false, false);
	MapMoveKey(EKeys::A, false, true);
	MapMoveKey(EKeys::Left, false, true);
	MapMoveKey(EKeys::W, true, false);
	MapMoveKey(EKeys::Up, true, false);
	MapMoveKey(EKeys::S, true, true);
	MapMoveKey(EKeys::Down, true, true);
	MapMoveKey(EKeys::Gamepad_LeftX, false, false);
	MapMoveKey(EKeys::Gamepad_LeftY, true, false);

	// Look (Mouse 2D + Gamepad Right Stick)
	ExplorationMappingContext->MapKey(IA_Look, EKeys::Mouse2D);
	ExplorationMappingContext->MapKey(IA_Look, EKeys::Gamepad_Right2D);

	// Discrete Exploration Actions
	ExplorationMappingContext->MapKey(IA_Jump, EKeys::SpaceBar);
	ExplorationMappingContext->MapKey(IA_Sprint, EKeys::LeftShift);
	ExplorationMappingContext->MapKey(IA_Sprint, EKeys::RightShift);
	ExplorationMappingContext->MapKey(IA_Interact, EKeys::E);
	ExplorationMappingContext->MapKey(IA_ToggleCamera, EKeys::V);
	ExplorationMappingContext->MapKey(IA_ToggleLighting, EKeys::L);
	ExplorationMappingContext->MapKey(IA_ReturnEntrance, EKeys::H);
	ExplorationMappingContext->MapKey(IA_CameraZoom, EKeys::MouseWheelAxis);
}

void AVillaPlayerController::BuildAndroidTouchInterface()
{
	AndroidTouchInterface = NewObject<UTouchInterface>(this, TEXT("VillaVirtualTouchInterface"));
	if (!AndroidTouchInterface)
	{
		return;
	}

	FTouchInputControl LeftMoveStick;
	LeftMoveStick.Center = FVector2D(0.16f, 0.76f);
	LeftMoveStick.VisualSize = FVector2D(132.0f, 132.0f);
	LeftMoveStick.ThumbSize = FVector2D(58.0f, 58.0f);
	LeftMoveStick.InteractionSize = FVector2D(170.0f, 170.0f);
	LeftMoveStick.InputScale = FVector2D(1.0f, 1.0f);
	LeftMoveStick.MainInputKey = EKeys::Gamepad_LeftX;
	LeftMoveStick.AltInputKey = EKeys::Gamepad_LeftY;
	LeftMoveStick.bTreatInputAsDelta = false;

	AndroidTouchInterface->Controls.Add(LeftMoveStick);
	AndroidTouchInterface->ActiveOpacity = 0.65f;
	AndroidTouchInterface->InactiveOpacity = 0.30f;
	AndroidTouchInterface->StartupDelay = 0.0f;

	ActivateTouchInterface(AndroidTouchInterface);
}

void AVillaPlayerController::CreateAndShowHud()
{
	if (ExplorationHud)
	{
		return;
	}
	ExplorationHud = CreateWidget<UVillaExplorationHudWidget>(this, UVillaExplorationHudWidget::StaticClass());
	if (ExplorationHud)
	{
		ExplorationHud->BindController(this);
		ExplorationHud->AddToViewport(10);
	}
}

void AVillaPlayerController::SetupInputComponent()
{
	Super::SetupInputComponent();
	BuildEnhancedInputAssets();

	if (UEnhancedInputComponent* EIC = Cast<UEnhancedInputComponent>(InputComponent))
	{
		EIC->BindAction(IA_Move, ETriggerEvent::Triggered, this, &AVillaPlayerController::HandleMoveInput);
		EIC->BindAction(IA_Look, ETriggerEvent::Triggered, this, &AVillaPlayerController::HandleLookInput);
		EIC->BindAction(IA_Jump, ETriggerEvent::Started, this, &AVillaPlayerController::HandleJumpStarted);
		EIC->BindAction(IA_Jump, ETriggerEvent::Completed, this, &AVillaPlayerController::HandleJumpCompleted);
		EIC->BindAction(IA_Sprint, ETriggerEvent::Started, this, &AVillaPlayerController::HandleSprintStarted);
		EIC->BindAction(IA_Sprint, ETriggerEvent::Completed, this, &AVillaPlayerController::HandleSprintCompleted);
		EIC->BindAction(IA_Interact, ETriggerEvent::Started, this, &AVillaPlayerController::TriggerInteractAction);
		EIC->BindAction(IA_ToggleCamera, ETriggerEvent::Started, this, &AVillaPlayerController::TriggerToggleCameraMode);
		EIC->BindAction(IA_ToggleLighting, ETriggerEvent::Started, this, &AVillaPlayerController::TriggerToggleLightingPreset);
		EIC->BindAction(IA_ReturnEntrance, ETriggerEvent::Started, this, &AVillaPlayerController::TriggerReturnToEntrance);
		EIC->BindAction(IA_CameraZoom, ETriggerEvent::Triggered, this, &AVillaPlayerController::HandleZoomInput);
	}

	if (InputComponent)
	{
		InputComponent->BindTouch(IE_Pressed, this, &AVillaPlayerController::HandleTouchPressed);
		InputComponent->BindTouch(IE_Repeat, this, &AVillaPlayerController::HandleTouchMoved);
		InputComponent->BindTouch(IE_Released, this, &AVillaPlayerController::HandleTouchReleased);
	}
}

void AVillaPlayerController::PlayerTick(float DeltaTime)
{
	Super::PlayerTick(DeltaTime);

	if (!IsLocalController())
	{
		return;
	}

	if (FeedbackClearTimer > 0.0f)
	{
		FeedbackClearTimer -= DeltaTime;
		if (FeedbackClearTimer <= 0.0f && ExplorationHud)
		{
			ExplorationHud->ShowFeedbackBanner(FString());
		}
	}

	if (APawn* ControlledPawn = GetPawn())
	{
		const EVillaArchitecturalRoom CurrentRoom =
			AVillaArchitectureBuilder::GetArchitecturalRoomForLocation(ControlledPawn->GetActorLocation());
		if (CurrentRoom != LastObservedRoom)
		{
			LastObservedRoom = CurrentRoom;
			RefreshHudState();
		}
	}

	if (ExplorationHud)
	{
		FString Prompt;
		FindFocusedInteractable(Prompt);
		ExplorationHud->SetInteractionPrompt(Prompt);
	}
}

void AVillaPlayerController::HandleMoveInput(const FInputActionValue& Value)
{
	const FVector2D Axis = Value.Get<FVector2D>();
	if (AVillaCharacter* VillaChar = Cast<AVillaCharacter>(GetPawn()))
	{
		VillaChar->MoveForward(Axis.Y);
		VillaChar->MoveRight(Axis.X);
	}
}

void AVillaPlayerController::HandleLookInput(const FInputActionValue& Value)
{
	const FVector2D Look = Value.Get<FVector2D>();
	AddYawInput(Look.X);
	AddPitchInput(-Look.Y);
}

void AVillaPlayerController::HandleJumpStarted()
{
	if (AVillaCharacter* VillaChar = Cast<AVillaCharacter>(GetPawn()))
	{
		VillaChar->Jump();
	}
}

void AVillaPlayerController::HandleJumpCompleted()
{
	if (AVillaCharacter* VillaChar = Cast<AVillaCharacter>(GetPawn()))
	{
		VillaChar->StopJumping();
	}
}

void AVillaPlayerController::HandleSprintStarted()
{
	if (AVillaCharacter* VillaChar = Cast<AVillaCharacter>(GetPawn()))
	{
		VillaChar->SetSprinting(true);
		RefreshHudState();
	}
}

void AVillaPlayerController::HandleSprintCompleted()
{
	if (AVillaCharacter* VillaChar = Cast<AVillaCharacter>(GetPawn()))
	{
		VillaChar->SetSprinting(false);
		RefreshHudState();
	}
}

void AVillaPlayerController::HandleZoomInput(const FInputActionValue& Value)
{
	const float WheelDelta = Value.Get<float>();
	if (AVillaCharacter* VillaChar = Cast<AVillaCharacter>(GetPawn()))
	{
		VillaChar->AdjustCameraZoom(WheelDelta * -35.0f);
	}
}

void AVillaPlayerController::HandleTouchPressed(ETouchIndex::Type FingerIndex, FVector Location)
{
	int32 ViewW = 0;
	int32 ViewH = 0;
	GetViewportSize(ViewW, ViewH);

	// Right-half screen drag controls camera look; left-half belongs to virtual joystick
	if (ViewW <= 0 || Location.X >= ViewW * 0.38f)
	{
		bTouchLooking = true;
		PrevTouchLookPos = FVector2D(Location.X, Location.Y);
	}
}

void AVillaPlayerController::HandleTouchMoved(ETouchIndex::Type FingerIndex, FVector Location)
{
	if (!bTouchLooking)
	{
		return;
	}
	const FVector2D CurrentPos(Location.X, Location.Y);
	const FVector2D Delta = CurrentPos - PrevTouchLookPos;
	PrevTouchLookPos = CurrentPos;

	AddYawInput(Delta.X * 0.22f);
	AddPitchInput(Delta.Y * 0.18f);
}

void AVillaPlayerController::HandleTouchReleased(ETouchIndex::Type /*FingerIndex*/, FVector /*Location*/)
{
	bTouchLooking = false;
}

AActor* AVillaPlayerController::FindFocusedInteractable(FString& OutPrompt) const
{
	OutPrompt.Reset();

	APawn* ControlledPawn = GetPawn();
	UWorld* World = GetWorld();
	if (!ControlledPawn || !World)
	{
		return nullptr;
	}

	FVector CamLoc;
	FRotator CamRot;
	GetPlayerViewPoint(CamLoc, CamRot);

	const FVector TraceEnd = CamLoc + CamRot.Vector() * 480.0f;
	FHitResult Hit;
	FCollisionQueryParams Params(SCENE_QUERY_STAT(VillaInteractTrace), false, ControlledPawn);

	if (World->LineTraceSingleByChannel(Hit, CamLoc, TraceEnd, ECC_Visibility, Params))
	{
		if (AVillaDoorActor* Door = Cast<AVillaDoorActor>(Hit.GetActor()))
		{
			if (FVector::Dist(ControlledPawn->GetActorLocation(), Door->GetActorLocation()) <= 360.0f)
			{
				OutPrompt = Door->GetInteractionPromptText();
				return Door;
			}
		}
		if (AVillaInteractableProp* Prop = Cast<AVillaInteractableProp>(Hit.GetActor()))
		{
			if (FVector::Dist(ControlledPawn->GetActorLocation(), Prop->GetActorLocation()) <= 340.0f)
			{
				OutPrompt = Prop->GetInteractionPromptText();
				return Prop;
			}
		}
	}

	// Proximity fallback for touch/third-person convenience within 260cm
	AActor* BestActor = nullptr;
	float BestDist = 260.0f;
	const FVector PawnLoc = ControlledPawn->GetActorLocation();

	for (TActorIterator<AVillaDoorActor> It(World); It; ++It)
	{
		const float Dist = FVector::Dist(PawnLoc, It->GetActorLocation());
		if (Dist < BestDist)
		{
			BestDist = Dist;
			BestActor = *It;
			OutPrompt = It->GetInteractionPromptText();
		}
	}
	for (TActorIterator<AVillaInteractableProp> It(World); It; ++It)
	{
		const float Dist = FVector::Dist(PawnLoc, It->GetActorLocation());
		if (Dist < BestDist)
		{
			BestDist = Dist;
			BestActor = *It;
			OutPrompt = It->GetInteractionPromptText();
		}
	}
	return BestActor;
}

void AVillaPlayerController::TriggerInteractAction()
{
	FString Prompt;
	AActor* Target = FindFocusedInteractable(Prompt);
	if (!Target)
	{
		return;
	}

	if (AVillaDoorActor* Door = Cast<AVillaDoorActor>(Target))
	{
		if (AVillaCharacter* VillaChar = Cast<AVillaCharacter>(GetPawn()))
		{
			VillaChar->ServerToggleDoor(Door);
			PostFeedbackMessage(FString::Printf(TEXT("%s %s"), Door->IsDoorOpen() ? TEXT("Closed") : TEXT("Opened"), *Door->DoorLabel));
		}
		return;
	}

	if (AVillaInteractableProp* Prop = Cast<AVillaInteractableProp>(Target))
	{
		const FString Result = Prop->TriggerInteraction();
		PostFeedbackMessage(Result);
	}
}

void AVillaPlayerController::TriggerToggleCameraMode()
{
	if (AVillaCharacter* VillaChar = Cast<AVillaCharacter>(GetPawn()))
	{
		VillaChar->ToggleCameraMode();
		RefreshHudState();
	}
}

void AVillaPlayerController::TriggerToggleLightingPreset()
{
	if (UWorld* World = GetWorld())
	{
		for (TActorIterator<AVillaLightingController> It(World); It; ++It)
		{
			It->ToggleLightingPreset();
			const bool bNight = (It->GetLightingPreset() == EVillaLightingPreset::Night);
			PostFeedbackMessage(bNight ? TEXT("Switched lighting to Night preset") : TEXT("Switched lighting to Daylight preset"));
			break;
		}
	}
	RefreshHudState();
}

void AVillaPlayerController::TriggerToggleSprint()
{
	if (AVillaCharacter* VillaChar = Cast<AVillaCharacter>(GetPawn()))
	{
		VillaChar->SetSprinting(!VillaChar->IsSprinting());
		RefreshHudState();
	}
}

void AVillaPlayerController::TriggerReturnToEntrance()
{
	if (AVillaCharacter* VillaChar = Cast<AVillaCharacter>(GetPawn()))
	{
		const FTransform EntranceTx = AVillaArchitectureBuilder::GetMainEntranceSpawnTransform();
		VillaChar->TeleportTo(EntranceTx.GetLocation(), EntranceTx.GetRotation().Rotator(), false, true);
		SetControlRotation(EntranceTx.GetRotation().Rotator());
		PostFeedbackMessage(TEXT("Returned to Main Entrance & Reception"));
		RefreshHudState();
	}
}

void AVillaPlayerController::TriggerCycleQualityTier()
{
	UGameInstance* GI = GetGameInstance();
	UVillaGraphicsSettingsSubsystem* Gfx = GI ? GI->GetSubsystem<UVillaGraphicsSettingsSubsystem>() : nullptr;
	if (!Gfx)
	{
		return;
	}

	EVillaQualityTier NextTier = EVillaQualityTier::Medium;
	switch (Gfx->GetActiveQualityTier())
	{
	case EVillaQualityTier::Low: NextTier = EVillaQualityTier::Medium; break;
	case EVillaQualityTier::Medium: NextTier = EVillaQualityTier::High; break;
	case EVillaQualityTier::High: NextTier = EVillaQualityTier::Low; break;
	}
	Gfx->ApplyQualityTier(NextTier, false);
	RefreshHudState();
}

void AVillaPlayerController::RefreshHudState()
{
	if (!ExplorationHud)
	{
		return;
	}

	FString RoomName = AVillaArchitectureBuilder::GetRoomDisplayName(LastObservedRoom);
	EVillaCameraMode CamMode = EVillaCameraMode::ThirdPerson;
	bool bSprinting = false;
	if (AVillaCharacter* VillaChar = Cast<AVillaCharacter>(GetPawn()))
	{
		CamMode = VillaChar->GetCameraMode();
		bSprinting = VillaChar->IsSprinting();
	}

	EVillaLightingPreset LightPreset = EVillaLightingPreset::Daylight;
	if (UWorld* World = GetWorld())
	{
		for (TActorIterator<AVillaLightingController> It(World); It; ++It)
		{
			LightPreset = It->GetLightingPreset();
			break;
		}
	}

	EVillaQualityTier Tier = EVillaQualityTier::Medium;
	if (UGameInstance* GI = GetGameInstance())
	{
		if (UVillaGraphicsSettingsSubsystem* Gfx = GI->GetSubsystem<UVillaGraphicsSettingsSubsystem>())
		{
			Tier = Gfx->GetActiveQualityTier();
		}
	}

	ExplorationHud->UpdateStatusDisplay(RoomName, CamMode, LightPreset, Tier, bSprinting);
}

void AVillaPlayerController::PostFeedbackMessage(const FString& Message)
{
	if (ExplorationHud)
	{
		ExplorationHud->ShowFeedbackBanner(Message);
		FeedbackClearTimer = 4.0f;
	}
}
