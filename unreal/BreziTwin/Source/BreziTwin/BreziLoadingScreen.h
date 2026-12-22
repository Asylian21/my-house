#pragma once

#include "CoreMinimal.h"

class SWidget;

namespace BreziLoading
{
    void Prepare();
    TSharedRef<SWidget> Screen(bool bEntering);
    bool Painted(bool bEntering);
}
