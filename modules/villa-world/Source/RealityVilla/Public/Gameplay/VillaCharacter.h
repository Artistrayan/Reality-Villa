#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "World/VillaWorldTypes.h"
#include "VillaCharacter.generated.h"

class AVillaDoorActor;
class UCameraComponent;
class USpringArmComponent;
class UStaticMeshComponent;

/**
 * Network-replicated Avatar Character for Reality Villa.
 * Supports smooth Third-Person and First-Person exploration, Sprint/Walk,
 * smooth camera collision & zoom, server-validated door/zone interactions,
 * and skips local camera/mesh visuals on Dedicated Server instances.
 */
UCLASS()
class REALITYVILLA_API AVillaCharacter : public ACharacter
{
	GENERATED_BODY()

public:
	AVillaCharacter();

	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;
	virtual void SetupPlayerInputComponent(class UInputComponent* PlayerInputComponent) override;

	UFUNCTION(Server, Reliable, WithValidation)
	void ServerNotifyZoneEntered(EVillaZoneId ZoneId);

	UFUNCTION(Server, Reliable, WithValidation)
	void ServerToggleDoor(AVillaDoorActor* TargetDoor);

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Input")
	void MoveForward(float Value);

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Input")
	void MoveRight(float Value);

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Input")
	void SetSprinting(bool bNewSprinting);

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Input")
	bool IsSprinting() const { return bIsSprinting; }

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Camera")
	void ToggleCameraMode();

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Camera")
	void SetCameraMode(EVillaCameraMode NewMode);

	UFUNCTION(BlueprintPure, Category = "RealityVilla|Camera")
	EVillaCameraMode GetCameraMode() const { return CameraMode; }

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Camera")
	void AdjustCameraZoom(float DeltaArmLengthCm);

protected:
	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Camera")
	TObjectPtr<USpringArmComponent> CameraBoom;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Camera")
	TObjectPtr<UCameraComponent> FollowCamera;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Avatar")
	TObjectPtr<UStaticMeshComponent> AvatarTorsoMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Avatar")
	TObjectPtr<UStaticMeshComponent> AvatarHeadMesh;

	UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "RealityVilla|Movement")
	float WalkSpeedCmPerSec = 360.0f;

	UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "RealityVilla|Movement")
	float SprintSpeedCmPerSec = 620.0f;

private:
	EVillaCameraMode CameraMode = EVillaCameraMode::ThirdPerson;
	bool bIsSprinting = false;
	float DesiredThirdPersonArmCm = 320.0f;

	void BuildProxyAvatarVisuals();
};
