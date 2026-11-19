#include "../unreal/BreziTwin/Source/BreziTwin/BreziAvatarHeightPolicy.h"
#include <iostream>
#include <limits>
#include <stdexcept>

using namespace BreziAvatarHeight;
static int Checks = 0;
void Check(bool Value, const char* Message)
{
    ++Checks;
    if (!Value) throw std::runtime_error(Message);
}

void CheckDimensions(const Dimensions& Value, double Body, double Eye, double Half)
{
    Check(Value.BodyHeightCm == Body, "body height must match the selection");
    Check(Value.EyeHeightCm == Eye, "eye height must be 11 cm below the crown");
    Check(Value.CapsuleHalfHeightCm == Half, "capsule must enclose the full body height");
    Check(Value.EyeHeightCm > 0 && Value.EyeHeightCm < Value.BodyHeightCm,
        "eye must remain inside the body at every accepted height");
}

int main()
{
    CheckDimensions(Resolve(Mode::Tall198), 198.0, 187.0, 99.0);
    CheckDimensions(Resolve(Mode::Short161), 161.0, 150.0, 80.5);
    CheckDimensions(Resolve(Mode::Custom), 170.0, 159.0, 85.0);
    CheckDimensions(Resolve(Mode::Custom, 100.0), 100.0, 89.0, 50.0);
    CheckDimensions(Resolve(Mode::Custom, 230.0), 230.0, 219.0, 115.0);
    CheckDimensions(Resolve(Mode::Custom, 183.5), 183.5, 172.5, 91.75);
    for (double Height : {100.0, 100.01, 161.0, 170.0, 198.0, 229.99, 230.0})
        Check(IsValidHeight(Height), "inclusive valid range must accept finite heights");
    for (double Height : {0.0, -170.0, 99.99, 230.01,
        std::numeric_limits<double>::quiet_NaN(), std::numeric_limits<double>::infinity(),
        -std::numeric_limits<double>::infinity()})
    {
        Check(!IsValidHeight(Height), "invalid height must be rejected before a runtime change");
        CheckDimensions(Resolve(Mode::Custom, Height), 170.0, 159.0, 85.0);
        CheckDimensions(Resolve(Mode::Tall198, Height), 198.0, 187.0, 99.0);
        CheckDimensions(Resolve(Mode::Short161, Height), 161.0, 150.0, 80.5);
    }
    for (Mode Value : {Mode::Tall198, Mode::Short161, Mode::Custom})
        Check(NormalizeMode(Value) == Value, "valid mode must be preserved");
    for (int Value : {-1, 3, 99, std::numeric_limits<int>::max()})
    {
        const Mode Invalid = static_cast<Mode>(Value);
        Check(NormalizeMode(Invalid) == Mode::Tall198, "unknown mode must restore the default 198 cm choice");
        CheckDimensions(Resolve(Invalid, 161.0), 198.0, 187.0, 99.0);
    }
    std::cout << Checks << " avatar height policy checks passed; no native camera or collision proof\n";
}
