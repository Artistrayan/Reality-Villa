#pragma once

#include "CoreMinimal.h"
#include "GameFramework/PlayerController.h"
#include "InputActionValue.h"
#include "World/VillaWorldTypes.h"
#include "VillaPlayerController.generated.h"

class UInputAction;
class UInputMappingContext;
class UTouchInterface;
class UVillaExplorationHudWidget;

/**
 * Reality Villa exploration PlayerController supporting:
 * - EnhancedInput keyboard/mouse controls (WASD, Shift Run, E Interact, V 1P/3P, L Day/Night, H Entrance, Wheel Zoom)
 * - Programmatic Touch Interface virtual joystick + touch swipe look for Android
 * - Contextual door/object interaction trace & HUD status readout
 */
UCLASS()
class REALITYVILLA_API AVillaPlayerController : public APlayerController
{
	GENERATED_BODY()

public:
	AVillaPlayerController();

	virtual void BeginPlay() override;
	virtual void SetupInputComponent() override;
	virtual void PlayerTick(float DeltaTime) override;

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Exploration")
	void TriggerInteractAction();

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Exploration")
	void TriggerToggleCameraMode();

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Exploration")
	void TriggerToggleLightingPreset();

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Exploration")
	void TriggerToggleSprint();

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Exploration")
	void TriggerReturnToEntrance();

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Exploration")
	void TriggerCycleQualityTier();

protected:
	UPROPERTY(Transient)
	TObjectPtr<UInputMappingContext> ExplorationMappingContext;

	UPROPERTY(Transient)
	TObjectPtr<UInputAction> IA_Move;

	UPROPERTY(Transient)
	TObjectPtr<UInputAction> IA_Look;

	UPROPERTY(Transient)
	TObjectPtr<UInputAction> IA_Jump;

	UPROPERTY(Transient)
	TObjectPtr<UInputAction> IA_Sprint;

	UPROPERTY(Transient)
	TObjectPtr<UInputAction> IA_Interact;

	UPROPERTY(Transient)
	TObjectPtr<UInputAction> IA_ToggleCamera;

	UPROPERTY(Transient)
	TObjectPtr<UInputAction> IA_ToggleLighting;

	UPROPERTY(Transient)
	TObjectPtr<UInputAction> IA_ReturnEntrance;

	UPROPERTY(Transient)
	TObjectPtr<UInputAction> IA_CameraZoom;

	UPROPERTY(Transient)
	TObjectPtr<UVillaExplorationHudWidget> ExplorationHud;

	UPROPERTY(Transient)
	TObjectPtr<UTouchInterface> AndroidTouchInterface;

private:
	bool bTouchLooking = false;
	FVector2D PrevTouchLookPos = FVector2D::ZeroVector;
	float FeedbackClearTimer = 0.0f;
	EVillaArchitecturalRoom LastObservedRoom = EVillaArchitecturalRoom::MainEntranceAndReception;

	void BuildEnhancedInputAssets();
	void BuildAndroidTouchInterface();
	void CreateAndShowHud();

	void HandleMoveInput(const FInputActionValue& Value);
	void HandleLookInput(const FInputActionValue& Value);
	void HandleJumpStarted();
	void HandleJumpCompleted();
	void HandleSprintStarted();
	void HandleSprintCompleted();
	void HandleZoomInput(const FInputActionValue& Value);

	void HandleTouchPressed(ETouchIndex::Type FingerIndex, FVector Location);
	void HandleTouchMoved(ETouchIndex::Type FingerIndex, FVector Location);
	void HandleTouchReleased(ETouchIndex::Type FingerIndex, FVector Location);

	AActor* FindFocusedInteractable(FString& OutPrompt) const;
	void RefreshHudState();
	void PostFeedbackMessage(const FString& Message);
};
