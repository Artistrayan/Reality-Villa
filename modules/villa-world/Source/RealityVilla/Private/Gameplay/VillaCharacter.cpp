#include "Gameplay/VillaCharacter.h"
#include "Gameplay/VillaGameMode.h"
#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/InputComponent.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/SpringArmComponent.h"

AVillaCharacter::AVillaCharacter()
{
	bReplicates = true;
	SetReplicateMovement(true);

	GetCapsuleComponent()->InitCapsuleSize(38.0f, 92.0f);

	bUseControllerRotationPitch = false;
	bUseControllerRotationYaw = false;
	bUseControllerRotationRoll = false;

	UCharacterMovementComponent* MoveComp = GetCharacterMovement();
	MoveComp->bOrientRotationToMovement = true;
	MoveComp->RotationRate = FRotator(0.0f, 520.0f, 0.0f);
	MoveComp->MaxWalkSpeed = 420.0f;
	MoveComp->BrakingDecelerationWalking = 1800.0f;
	MoveComp->NetworkSmoothingMode = ENetworkSmoothingMode::Exponential;

	if (!IsRunningDedicatedServer())
	{
		CameraBoom = CreateDefaultSubobject<USpringArmComponent>(TEXT("CameraBoom"));
		CameraBoom->SetupAttachment(RootComponent);
		CameraBoom->TargetArmLength = 340.0f;
		CameraBoom->bUsePawnControlRotation = true;
		CameraBoom->bDoCollisionTest = true;

		FollowCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("FollowCamera"));
		FollowCamera->SetupAttachment(CameraBoom, USpringArmComponent::SocketName);
		FollowCamera->bUsePawnControlRotation = false;
	}
}

void AVillaCharacter::BeginPlay()
{
	Super::BeginPlay();
}

void AVillaCharacter::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
	Super::SetupPlayerInputComponent(PlayerInputComponent);
	if (!PlayerInputComponent)
	{
		return;
	}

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
