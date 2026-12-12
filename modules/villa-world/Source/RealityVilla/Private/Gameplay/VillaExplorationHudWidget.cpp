#include "Gameplay/VillaExplorationHudWidget.h"
#include "Gameplay/VillaPlayerController.h"
#include "Blueprint/WidgetTree.h"
#include "Components/Border.h"
#include "Components/Button.h"
#include "Components/CanvasPanel.h"
#include "Components/CanvasPanelSlot.h"
#include "Components/HorizontalBox.h"
#include "Components/HorizontalBoxSlot.h"
#include "Components/TextBlock.h"
#include "Components/VerticalBox.h"
#include "Components/VerticalBoxSlot.h"

TSharedRef<SWidget> UVillaExplorationHudWidget::RebuildWidget()
{
	if (WidgetTree && !WidgetTree->RootWidget)
	{
		UCanvasPanel* RootCanvas = WidgetTree->ConstructWidget<UCanvasPanel>(UCanvasPanel::StaticClass(), TEXT("RootCanvas"));
		WidgetTree->RootWidget = RootCanvas;

		// Top-Left Zone & Status Panel
		UBorder* StatusCard = WidgetTree->ConstructWidget<UBorder>(UBorder::StaticClass(), TEXT("StatusCard"));
		StatusCard->SetBrushColor(FLinearColor(0.05f, 0.06f, 0.08f, 0.78f));
		StatusCard->SetPadding(FMargin(14.0f, 10.0f));
		if (UCanvasPanelSlot* CardSlot = RootCanvas->AddChildToCanvas(StatusCard))
		{
			CardSlot->SetAnchors(FAnchors(0.0f, 0.0f, 0.0f, 0.0f));
			CardSlot->SetPosition(FVector2D(20.0f, 18.0f));
			CardSlot->SetAutoSize(true);
		}

		UVerticalBox* StatusBox = WidgetTree->ConstructWidget<UVerticalBox>(UVerticalBox::StaticClass(), TEXT("StatusBox"));
		StatusCard->SetContent(StatusBox);

		ZoneTitleText = WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass(), TEXT("ZoneTitleText"));
		ZoneTitleText->SetText(FText::FromString(TEXT("1. Main Entrance & Reception")));
		ZoneTitleText->SetColorAndOpacity(FSlateColor(FLinearColor(0.98f, 0.96f, 0.90f, 1.0f)));
		StatusBox->AddChildToVerticalBox(ZoneTitleText);

		ModeSubtitleText = WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass(), TEXT("ModeSubtitleText"));
		ModeSubtitleText->SetText(FText::FromString(TEXT("3P Camera | Daylight | Quality: High | WASD Move, Shift Run, E Interact, V 1P/3P, L Light, H Entrance")));
		ModeSubtitleText->SetColorAndOpacity(FSlateColor(FLinearColor(0.76f, 0.78f, 0.82f, 1.0f)));
		StatusBox->AddChildToVerticalBox(ModeSubtitleText);

		// Top-Right Action Bar (Mouse & Touch accessible >= 44px hit target)
		UHorizontalBox* ActionRow = WidgetTree->ConstructWidget<UHorizontalBox>(UHorizontalBox::StaticClass(), TEXT("ActionRow"));
		if (UCanvasPanelSlot* RowSlot = RootCanvas->AddChildToCanvas(ActionRow))
		{
			RowSlot->SetAnchors(FAnchors(1.0f, 0.0f, 1.0f, 0.0f));
			RowSlot->SetAlignment(FVector2D(1.0f, 0.0f));
			RowSlot->SetPosition(FVector2D(-20.0f, 18.0f));
			RowSlot->SetAutoSize(true);
		}

		auto AddActionButton = [ActionRow](UButton* Btn)
		{
			if (Btn)
			{
				if (UHorizontalBoxSlot* HSlot = ActionRow->AddChildToHorizontalBox(Btn))
				{
					HSlot->SetPadding(FMargin(4.0f, 0.0f));
				}
			}
		};

		UTextBlock* InteractLabel = nullptr;
		if (UButton* BtnInteract = CreateHudButton(TEXT("BtnInteract"), TEXT("Interact [E]"), InteractLabel))
		{
			BtnInteract->OnClicked.AddDynamic(this, &UVillaExplorationHudWidget::HandleInteractClicked);
			AddActionButton(BtnInteract);
		}
		if (UButton* BtnCamera = CreateHudButton(TEXT("BtnCamera"), TEXT("Cam: 3P [V]"), CameraBtnLabel))
		{
			BtnCamera->OnClicked.AddDynamic(this, &UVillaExplorationHudWidget::HandleCameraClicked);
			AddActionButton(BtnCamera);
		}
		if (UButton* BtnLight = CreateHudButton(TEXT("BtnLight"), TEXT("Daylight [L]"), LightBtnLabel))
		{
			BtnLight->OnClicked.AddDynamic(this, &UVillaExplorationHudWidget::HandleLightingClicked);
			AddActionButton(BtnLight);
		}
		if (UButton* BtnSprint = CreateHudButton(TEXT("BtnSprint"), TEXT("Walk [Shift]"), SprintBtnLabel))
		{
			BtnSprint->OnClicked.AddDynamic(this, &UVillaExplorationHudWidget::HandleSprintClicked);
			AddActionButton(BtnSprint);
		}
		if (UButton* BtnEntrance = CreateHudButton(TEXT("BtnEntrance"), TEXT("Entrance [H]"), QualityBtnLabel))
		{
			UTextBlock* Unused = QualityBtnLabel;
			if (Unused) { Unused->SetText(FText::FromString(TEXT("Entrance [H]"))); }
			QualityBtnLabel = nullptr;
			BtnEntrance->OnClicked.AddDynamic(this, &UVillaExplorationHudWidget::HandleEntranceClicked);
			AddActionButton(BtnEntrance);
		}
		if (UButton* BtnQuality = CreateHudButton(TEXT("BtnQuality"), TEXT("Tier: High"), QualityBtnLabel))
		{
			BtnQuality->OnClicked.AddDynamic(this, &UVillaExplorationHudWidget::HandleQualityClicked);
			AddActionButton(BtnQuality);
		}

		// Bottom-Center Prompt & Feedback Stack
		UVerticalBox* BottomStack = WidgetTree->ConstructWidget<UVerticalBox>(UVerticalBox::StaticClass(), TEXT("BottomStack"));
		if (UCanvasPanelSlot* BottomSlot = RootCanvas->AddChildToCanvas(BottomStack))
		{
			BottomSlot->SetAnchors(FAnchors(0.5f, 1.0f, 0.5f, 1.0f));
			BottomSlot->SetAlignment(FVector2D(0.5f, 1.0f));
			BottomSlot->SetPosition(FVector2D(0.0f, -34.0f));
			BottomSlot->SetAutoSize(true);
		}

		PromptTextBlock = WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass(), TEXT("PromptTextBlock"));
		PromptTextBlock->SetColorAndOpacity(FSlateColor(FLinearColor(1.0f, 0.86f, 0.45f, 1.0f)));
		PromptTextBlock->SetVisibility(ESlateVisibility::Collapsed);
		BottomStack->AddChildToVerticalBox(PromptTextBlock);

		FeedbackTextBlock = WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass(), TEXT("FeedbackTextBlock"));
		FeedbackTextBlock->SetColorAndOpacity(FSlateColor(FLinearColor(0.85f, 0.96f, 0.90f, 1.0f)));
		FeedbackTextBlock->SetVisibility(ESlateVisibility::Collapsed);
		BottomStack->AddChildToVerticalBox(FeedbackTextBlock);
	}

	return Super::RebuildWidget();
}

UButton* UVillaExplorationHudWidget::CreateHudButton(const FName& Name, const FString& Label, UTextBlock*& OutLabel)
{
	if (!WidgetTree)
	{
		return nullptr;
	}
	UButton* Btn = WidgetTree->ConstructWidget<UButton>(UButton::StaticClass(), Name);
	Btn->SetBackgroundColor(FLinearColor(0.10f, 0.12f, 0.16f, 0.88f));

	OutLabel = WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass(), FName(*(Name.ToString() + TEXT("_Txt"))));
	OutLabel->SetText(FText::FromString(Label));
	OutLabel->SetColorAndOpacity(FSlateColor(FLinearColor(0.96f, 0.96f, 0.96f, 1.0f)));
	Btn->AddChild(OutLabel);
	return Btn;
}

void UVillaExplorationHudWidget::NativeConstruct()
{
	Super::NativeConstruct();
}

void UVillaExplorationHudWidget::BindController(AVillaPlayerController* InController)
{
	OwnerVillaPC = InController;
}

void UVillaExplorationHudWidget::UpdateStatusDisplay(
	const FString& ZoneTitle,
	EVillaCameraMode CameraMode,
	EVillaLightingPreset LightingPreset,
	EVillaQualityTier QualityTier,
	bool bIsSprinting)
{
	const FString CamStr = (CameraMode == EVillaCameraMode::FirstPerson) ? TEXT("1P") : TEXT("3P");
	const FString LightStr = (LightingPreset == EVillaLightingPreset::Night) ? TEXT("Night") : TEXT("Daylight");
	const FString TierStr = (QualityTier == EVillaQualityTier::Low) ? TEXT("Low")
		: ((QualityTier == EVillaQualityTier::Medium) ? TEXT("Medium") : TEXT("High"));

	if (ZoneTitleText)
	{
		ZoneTitleText->SetText(FText::FromString(ZoneTitle));
	}
	if (ModeSubtitleText)
	{
		ModeSubtitleText->SetText(FText::FromString(FString::Printf(
			TEXT("%s Camera | %s | %s | Tier: %s"),
			*CamStr,
			*LightStr,
			bIsSprinting ? TEXT("Running") : TEXT("Walking"),
			*TierStr)));
	}
	if (CameraBtnLabel)
	{
		CameraBtnLabel->SetText(FText::FromString(FString::Printf(TEXT("Cam: %s [V]"), *CamStr)));
	}
	if (LightBtnLabel)
	{
		LightBtnLabel->SetText(FText::FromString(FString::Printf(TEXT("%s [L]"), *LightStr)));
	}
	if (SprintBtnLabel)
	{
		SprintBtnLabel->SetText(FText::FromString(bIsSprinting ? TEXT("Run: ON") : TEXT("Walk [Shift]")));
	}
	if (QualityBtnLabel)
	{
		QualityBtnLabel->SetText(FText::FromString(FString::Printf(TEXT("Tier: %s"), *TierStr)));
	}
}

void UVillaExplorationHudWidget::SetInteractionPrompt(const FString& PromptText)
{
	if (!PromptTextBlock)
	{
		return;
	}
	if (PromptText.IsEmpty())
	{
		PromptTextBlock->SetVisibility(ESlateVisibility::Collapsed);
	}
	else
	{
		PromptTextBlock->SetText(FText::FromString(PromptText));
		PromptTextBlock->SetVisibility(ESlateVisibility::HitTestInvisible);
	}
}

void UVillaExplorationHudWidget::ShowFeedbackBanner(const FString& Message)
{
	if (!FeedbackTextBlock)
	{
		return;
	}
	if (Message.IsEmpty())
	{
		FeedbackTextBlock->SetVisibility(ESlateVisibility::Collapsed);
	}
	else
	{
		FeedbackTextBlock->SetText(FText::FromString(Message));
		FeedbackTextBlock->SetVisibility(ESlateVisibility::HitTestInvisible);
	}
}

void UVillaExplorationHudWidget::HandleInteractClicked()
{
	if (OwnerVillaPC.IsValid()) { OwnerVillaPC->TriggerInteractAction(); }
}

void UVillaExplorationHudWidget::HandleCameraClicked()
{
	if (OwnerVillaPC.IsValid()) { OwnerVillaPC->TriggerToggleCameraMode(); }
}

void UVillaExplorationHudWidget::HandleLightingClicked()
{
	if (OwnerVillaPC.IsValid()) { OwnerVillaPC->TriggerToggleLightingPreset(); }
}

void UVillaExplorationHudWidget::HandleSprintClicked()
{
	if (OwnerVillaPC.IsValid()) { OwnerVillaPC->TriggerToggleSprint(); }
}

void UVillaExplorationHudWidget::HandleEntranceClicked()
{
	if (OwnerVillaPC.IsValid()) { OwnerVillaPC->TriggerReturnToEntrance(); }
}

void UVillaExplorationHudWidget::HandleQualityClicked()
{
	if (OwnerVillaPC.IsValid()) { OwnerVillaPC->TriggerCycleQualityTier(); }
}
