#include "Gameplay/VillaCharacter.h"
#include "Gameplay/VillaGameMode.h"
#include "World/VillaDoorActor.h"
#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/InputComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/SpringArmComponent.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialInstanceDynamic.h"

AVillaCharacter::AVillaCharacter()
{
	PrimaryActorTick.bCanEverTick = true;
	bReplicates = true;
	SetReplicateMovement(true);

	GetCapsuleComponent()->InitCapsuleSize(36.0f, 90.0f);

	bUseControllerRotationPitch = false;
	bUseControllerRotationYaw = false;
	bUseControllerRotationRoll = false;

	UCharacterMovementComponent* MoveComp = GetCharacterMovement();
	MoveComp->bOrientRotationToMovement = true;
	MoveComp->RotationRate = FRotator(0.0f, 540.0f, 0.0f);
	MoveComp->MaxWalkSpeed = WalkSpeedCmPerSec;
	MoveComp->MaxStepHeight = 45.0f;
	MoveComp->SetWalkableFloorAngle(48.0f);
	MoveComp->BrakingDecelerationWalking = 2000.0f;
	MoveComp->NetworkSmoothingMode = ENetworkSmoothingMode::Exponential;

	if (!IsRunningDedicatedServer())
	{
		CameraBoom = CreateDefaultSubobject<USpringArmComponent>(TEXT("CameraBoom"));
		CameraBoom->SetupAttachment(RootComponent);
		CameraBoom->SetRelativeLocation(FVector(0.0f, 0.0f, 62.0f));
		CameraBoom->SocketOffset = FVector(0.0f, 38.0f, 18.0f);
		CameraBoom->TargetArmLength = DesiredThirdPersonArmCm;
		CameraBoom->ProbeSize = 14.0f;
		CameraBoom->bUsePawnControlRotation = true;
		CameraBoom->bDoCollisionTest = true;
		CameraBoom->bEnableCameraLag = true;
		CameraBoom->CameraLagSpeed = 12.0f;
		CameraBoom->bEnableCameraRotationLag = true;
		CameraBoom->CameraRotationLagSpeed = 16.0f;

		FollowCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("FollowCamera"));
		FollowCamera->SetupAttachment(CameraBoom, USpringArmComponent::SocketName);
		FollowCamera->bUsePawnControlRotation = false;

		AvatarTorsoMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("AvatarTorsoMesh"));
		AvatarTorsoMesh->SetupAttachment(RootComponent);
		AvatarTorsoMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);

		AvatarHeadMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("AvatarHeadMesh"));
		AvatarHeadMesh->SetupAttachment(RootComponent);
		AvatarHeadMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	}
}

void AVillaCharacter::BeginPlay()
{
	Super::BeginPlay();
	BuildProxyAvatarVisuals();
}

void AVillaCharacter::BuildProxyAvatarVisuals()
{
	if (IsRunningDedicatedServer() || !AvatarTorsoMesh || !AvatarHeadMesh)
	{
		return;
	}

	UStaticMesh* CylMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	UStaticMesh* SphereMesh = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	UMaterialInterface* BaseMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));

	if (CylMesh)
	{
		AvatarTorsoMesh->SetStaticMesh(CylMesh);
		AvatarTorsoMesh->SetRelativeLocation(FVector(0.0f, 0.0f, -6.0f));
		AvatarTorsoMesh->SetRelativeScale3D(FVector(0.42f, 0.34f, 1.12f));
	}
	if (SphereMesh)
	{
		AvatarHeadMesh->SetStaticMesh(SphereMesh);
		AvatarHeadMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 68.0f));
		AvatarHeadMesh->SetRelativeScale3D(FVector(0.32f, 0.32f, 0.34f));
	}

	if (BaseMat)
	{
		if (UMaterialInstanceDynamic* CoatMat = UMaterialInstanceDynamic::Create(BaseMat, this))
		{
			CoatMat->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.16f, 0.24f, 0.34f, 1.0f));
			CoatMat->SetVectorParameterValue(TEXT("BaseColor"), FLinearColor(0.16f, 0.24f, 0.34f, 1.0f));
			AvatarTorsoMesh->SetMaterial(0, CoatMat);
		}
		if (UMaterialInstanceDynamic* HeadMat = UMaterialInstanceDynamic::Create(BaseMat, this))
		{
			HeadMat->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.86f, 0.72f, 0.60f, 1.0f));
			HeadMat->SetVectorParameterValue(TEXT("BaseColor"), FLinearColor(0.86f, 0.72f, 0.60f, 1.0f));
			AvatarHeadMesh->SetMaterial(0, HeadMat);
		}
	}
}

void AVillaCharacter::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	if (CameraBoom)
	{
		const float TargetArm = (CameraMode == EVillaCameraMode::FirstPerson) ? 0.0f : DesiredThirdPersonArmCm;
		if (!FMath::IsNearlyEqual(CameraBoom->TargetArmLength, TargetArm, 0.5f))
		{
			CameraBoom->TargetArmLength = FMath::FInterpTo(CameraBoom->TargetArmLength, TargetArm, DeltaSeconds, 10.0f);
		}

		const FVector TargetOffset = (CameraMode == EVillaCameraMode::FirstPerson)
			? FVector::ZeroVector
			: FVector(0.0f, 38.0f, 18.0f);
		CameraBoom->SocketOffset = FMath::VInterpTo(CameraBoom->SocketOffset, TargetOffset, DeltaSeconds, 10.0f);
	}
}

void AVillaCharacter::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
	Super::SetupPlayerInputComponent(PlayerInputComponent);
	if (!PlayerInputComponent)
	{
		return;
	}

	// Keep legacy axis bindings as safe fallback alongside AVillaPlayerController EnhancedInput
	PlayerInputComponent->BindAxis(TEXT("MoveForward"), this, &AVillaCharacter::MoveForward);
	PlayerInputComponent->BindAxis(TEXT("MoveRight"), this, &AVillaCharacter::MoveRight);
	PlayerInputComponent->BindAxis(TEXT("Turn"), this, &APawn::AddControllerYawInput);
	PlayerInputComponent->BindAxis(TEXT("LookUp"), this, &APawn::AddControllerPitchInput);
}

void AVillaCharacter::MoveForward(float Value)
{
	if (Controller && !FMath::IsNearlyZero(Value))
	{
		const FRotator YawRot(0.0f, Controller->GetControlRotation().Yaw, 0.0f);
		const FVector Direction = FRotationMatrix(YawRot).GetUnitAxis(EAxis::X);
		AddMovementInput(Direction, Value);
	}
}

void AVillaCharacter::MoveRight(float Value)
{
	if (Controller && !FMath::IsNearlyZero(Value))
	{
		const FRotator YawRot(0.0f, Controller->GetControlRotation().Yaw, 0.0f);
		const FVector Direction = FRotationMatrix(YawRot).GetUnitAxis(EAxis::Y);
		AddMovementInput(Direction, Value);
	}
}

void AVillaCharacter::SetSprinting(bool bNewSprinting)
{
	bIsSprinting = bNewSprinting;
	if (UCharacterMovementComponent* MoveComp = GetCharacterMovement())
	{
		MoveComp->MaxWalkSpeed = bIsSprinting ? SprintSpeedCmPerSec : WalkSpeedCmPerSec;
	}
}

void AVillaCharacter::ToggleCameraMode()
{
	SetCameraMode(
		CameraMode == EVillaCameraMode::ThirdPerson
			? EVillaCameraMode::FirstPerson
			: EVillaCameraMode::ThirdPerson);
}

void AVillaCharacter::SetCameraMode(EVillaCameraMode NewMode)
{
	CameraMode = NewMode;
	const bool bFirstPerson = (CameraMode == EVillaCameraMode::FirstPerson);

	if (UCharacterMovementComponent* MoveComp = GetCharacterMovement())
	{
		MoveComp->bOrientRotationToMovement = !bFirstPerson;
	}
	bUseControllerRotationYaw = bFirstPerson;

	if (IsLocallyControlled())
	{
		if (AvatarTorsoMesh) { AvatarTorsoMesh->SetVisibility(!bFirstPerson); }
		if (AvatarHeadMesh) { AvatarHeadMesh->SetVisibility(!bFirstPerson); }
	}
}

void AVillaCharacter::AdjustCameraZoom(float DeltaArmLengthCm)
{
	if (CameraMode == EVillaCameraMode::FirstPerson)
	{
		return;
	}
	DesiredThirdPersonArmCm = FMath::Clamp(DesiredThirdPersonArmCm + DeltaArmLengthCm, 150.0f, 520.0f);
}

bool AVillaCharacter::ServerNotifyZoneEntered_Validate(EVillaZoneId ZoneId)
{
	return static_cast<uint8>(ZoneId) <= static_cast<uint8>(EVillaZoneId::EntertainmentLounge);
}

void AVillaCharacter::ServerNotifyZoneEntered_Implementation(EVillaZoneId ZoneId)
{
	if (!HasAuthority())
	{
		return;
	}

	if (APlayerController* PC = Cast<APlayerController>(GetController()))
	{
		if (AVillaGameMode* VGM = GetWorld()->GetAuthGameMode<AVillaGameMode>())
		{
			VGM->NotifyParticipantZoneChanged(PC, ZoneId);
		}
	}
}

bool AVillaCharacter::ServerToggleDoor_Validate(AVillaDoorActor* TargetDoor)
{
	return TargetDoor != nullptr;
}

void AVillaCharacter::ServerToggleDoor_Implementation(AVillaDoorActor* TargetDoor)
{
	if (HasAuthority() && TargetDoor)
	{
		TargetDoor->ToggleDoor();
	}
}
