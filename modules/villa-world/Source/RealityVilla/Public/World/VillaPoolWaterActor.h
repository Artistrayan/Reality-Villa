#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "VillaPoolWaterActor.generated.h"

class UMaterialInstanceDynamic;
class UPointLightComponent;
class UProceduralMeshComponent;
class UStaticMeshComponent;

/**
 * Real recessed swimming pool basin built with UProceduralMeshComponent
 * (floor, tiled side walls, underwater entry steps, coping perimeter, and water plane).
 */
UCLASS(Blueprintable)
class REALITYVILLA_API AVillaPoolWaterActor : public AActor
{
	GENERATED_BODY()

public:
	AVillaPoolWaterActor();

	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Pool")
	void ConfigurePool(float InLengthXCm = 750.0f, float InWidthYCm = 800.0f, float InDepthCm = 150.0f);

	UFUNCTION(BlueprintCallable, Category = "RealityVilla|Pool")
	void SetNightUnderwaterLights(bool bEnableNightGlow);

protected:
	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Pool")
	TObjectPtr<USceneComponent> PoolRoot;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Pool")
	TObjectPtr<UProceduralMeshComponent> BasinMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Pool")
	TObjectPtr<UProceduralMeshComponent> StepsMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Pool")
	TObjectPtr<UStaticMeshComponent> WaterSurfaceMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Pool")
	TObjectPtr<UPointLightComponent> UnderwaterLightA;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "RealityVilla|Pool")
	TObjectPtr<UPointLightComponent> UnderwaterLightB;

private:
	float LengthXCm = 750.0f;
	float WidthYCm = 800.0f;
	float DepthCm = 150.0f;
	float RippleTime = 0.0f;
	bool bPoolBuilt = false;

	void BuildPoolGeometry();
	static void AppendQuad(
		TArray<FVector>& Verts,
		TArray<int32>& Tris,
		TArray<FVector>& Normals,
		TArray<FVector2D>& UVs,
		const FVector& A,
		const FVector& B,
		const FVector& C,
		const FVector& D,
		const FVector& Normal,
		float UVScale = 0.01f);
};
