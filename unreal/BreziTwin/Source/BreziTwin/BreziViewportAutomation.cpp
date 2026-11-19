#if WITH_DEV_AUTOMATION_TESTS
#include "BreziPawn.h"
#include "Camera/CameraComponent.h"
#include "Camera/CameraTypes.h"
#include "Misc/AutomationTest.h"
#include "SceneView.h"

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FBreziAdaptiveCameraProjectionTest, "Brezi.Presentation.AdaptiveCameraProjection",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::ClientContext | EAutomationTestFlags::EngineFilter)

bool FBreziAdaptiveCameraProjectionTest::RunTest(const FString& Parameters)
{
    ABreziPawn* Defaults = GetMutableDefault<ABreziPawn>();
    UCameraComponent* Cameras[] = {Defaults->GetPhysicalCamera(),
        Cast<UCameraComponent>(Defaults->GetDefaultSubobjectByName(TEXT("AvatarPresentationCamera")))};
    const FIntPoint Sizes[] = {{1920, 1080}, {3024, 1890}, {3440, 1440}, {5120, 1440}, {1440, 2560}, {1001, 777}};
    for (UCameraComponent* Camera : Cameras)
    {
        if (!TestNotNull(TEXT("Both native camera lenses exist"), Camera)) continue;
        FMinimalViewInfo AuthoredView;
        Camera->GetCameraView(0, AuthoredView);
        TestFalse(TEXT("Camera uses the whole client rectangle"), AuthoredView.bConstrainAspectRatio);
        TestTrue(TEXT("Camera overrides inherited horizontal cropping"), AuthoredView.AspectRatioAxisConstraint.IsSet()
            && AuthoredView.AspectRatioAxisConstraint.GetValue() == AspectRatio_MaintainYFOV);
        TestTrue(TEXT("Authored horizontal FOV retains its 16:9 reference"),
            FMath::IsNearlyEqual(AuthoredView.AspectRatio, 16.0f / 9.0f, 0.000001f));
        for (float HorizontalFov : {34.0f, 58.0f, 75.0f, 100.0f})
        {
            const double HalfYFov = FMath::Atan(FMath::Tan(FMath::DegreesToRadians(HorizontalFov * 0.5)) / (16.0 / 9.0));
            const double ExpectedVerticalFov = FMath::RadiansToDegrees(2.0 * HalfYFov);
            for (FIntPoint Size : Sizes)
            {
                FMinimalViewInfo View = AuthoredView;
                View.FOV = HorizontalFov;
                FSceneViewProjectionData Projection;
                const FIntRect FullRectangle(0, 0, Size.X, Size.Y);
                Projection.SetViewRectangle(FullRectangle);
                // Deliberately supply the old X-axis policy: the actual native
                // lens must override it, including the third-person camera.
                FMinimalViewInfo::CalculateProjectionMatrixGivenViewRectangle(View, AspectRatio_MaintainXFOV, FullRectangle, Projection);
                const double ActualVerticalFov = FMath::RadiansToDegrees(2.0 * FMath::Atan(1.0 / Projection.ProjectionMatrix.M[1][1]));
                const double ActualHorizontalFov = FMath::RadiansToDegrees(2.0 * FMath::Atan(1.0 / Projection.ProjectionMatrix.M[0][0]));
                const double ExpectedHorizontalFov = FMath::RadiansToDegrees(2.0 * FMath::Atan(FMath::Tan(HalfYFov) * Size.X / Size.Y));
                const FString Context = FString::Printf(TEXT("%s %.0f-degree lens at %dx%d"), *Camera->GetName(), HorizontalFov, Size.X, Size.Y);
                TestTrue(Context + TEXT(" keeps vertical scene coverage"), FMath::IsNearlyEqual(ActualVerticalFov, ExpectedVerticalFov, 0.001));
                TestTrue(Context + TEXT(" reveals the correct horizontal scene coverage"), FMath::IsNearlyEqual(ActualHorizontalFov, ExpectedHorizontalFov, 0.001));
                TestTrue(Context + TEXT(" preserves square-pixel projection without stretch"),
                    FMath::IsNearlyEqual(Projection.ProjectionMatrix.M[1][1] / Projection.ProjectionMatrix.M[0][0], static_cast<double>(Size.X) / Size.Y, 0.00001));
                TestTrue(Context + TEXT(" uses every client pixel"), Projection.GetConstrainedViewRect() == FullRectangle);
            }
        }
    }
    return true;
}
#endif
