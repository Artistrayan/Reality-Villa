#pragma once

#include "CoreMinimal.h"
#include "Blueprint/UserWidget.h"
#include "World/VillaWorldTypes.h"
#include "VillaExplorationHudWidget.generated.h"

class AVillaPlayerController;
class UButton;
class UTextBlock;

/**
 * Programmatically built UMG Exploration HUD supporting Desktop & Android touch.
 * Displays active Zone, Camera mode, Lighting preset, Quality tier, interaction prompts,
 * and touch-friendly action buttons without requiring external .uasset Widget Blueprints.
 */
UCLASS()
class REALITYVILLA_API UVillaExplorationHudWidget : public UUserWidget
{
	GENERATED_BODY()

public:
	virtual TSharedRef<SWidget> RebuildWidget() override;
	virtual void NativeConstruct() override;

	void BindController(AVillaPlayerController* InController);

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|HUD")
	void UpdateStatusDisplay(
		const FString& ZoneTitle,
		EVillaCameraMode CameraMode,
		EVillaLightingPreset LightingPreset,
		EVillaQualityTier QualityTier,
		bool bIsSprinting);

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|HUD")
	void SetInteractionPrompt(const FString& PromptText);

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|HUD")
	void ShowFeedbackBanner(const FString& Message);

private:
	UPROPERTY(Transient)
	TWeakObjectPtr<AVillaPlayerController> OwnerVillaPC;

	UPROPERTY(Transient)
	TObjectPtr<UTextBlock> ZoneTitleText;

	UPROPERTY(Transient)
	TObjectPtr<UTextBlock> ModeSubtitleText;

	UPROPERTY(Transient)
	TObjectPtr<UTextBlock> PromptTextBlock;

	UPROPERTY(Transient)
	TObjectPtr<UTextBlock> FeedbackTextBlock;

	UPROPERTY(Transient)
	TObjectPtr<UTextBlock> CameraBtnLabel;

	UPROPERTY(Transient)
	TObjectPtr<UTextBlock> LightBtnLabel;

	UPROPERTY(Transient)
	TObjectPtr<UTextBlock> SprintBtnLabel;

	UPROPERTY(Transient)
	TObjectPtr<UTextBlock> QualityBtnLabel;

	UButton* CreateHudButton(const FName& Name, const FString& Label, UTextBlock*& OutLabel);

	UFUNCTION()
	void HandleInteractClicked();

	UFUNCTION()
	void HandleCameraClicked();

	UFUNCTION()
	void HandleLightingClicked();

	UFUNCTION()
	void HandleSprintClicked();

	UFUNCTION()
	void HandleEntranceClicked();

	UFUNCTION()
	void HandleQualityClicked();
};
