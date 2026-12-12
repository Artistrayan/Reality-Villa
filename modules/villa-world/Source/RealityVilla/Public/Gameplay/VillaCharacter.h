#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "World/VillaWorldTypes.h"
#include "VillaCharacter.generated.h"

class USpringArmComponent;
class UCameraComponent;

/**
 * Network-replicated Avatar Character for Reality Villa.
 * Skips local camera rendering on Dedicated Server instances.
 */
UCLASS()
class REALITYVILLA_API AVillaCharacter : public ACharacter
{
	GENERATED_BODY()

public:
	AVillaCharacter();

	virtual void BeginPlay() override;
	virtual void SetupPlayerInputComponent(class UInputComponent* PlayerInputComponent) override;

	UFUNCTION(Server, Reliable, WithValidation)
	void ServerNotifyZoneEntered(EVillaZoneId ZoneId);

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Input")
	void MoveForward(float Value);

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Input")
	void MoveRight(float Value);

protected:
	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Camera")
	TObjectPtr<USpringArmComponent> CameraBoom;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Camera")
	TObjectPtr<UCameraComponent> FollowCamera;
};
