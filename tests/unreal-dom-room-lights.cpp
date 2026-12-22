#include "../unreal/BreziTwin/Source/BreziTwin/BreziAtmosphereRooms.h"

#include <cstdlib>
#include <iostream>
#include <string>
#include <vector>

using namespace BreziAtmosphereRooms;

static int Checks = 0;
static void Check(bool Value, const char* Message)
{
    ++Checks;
    if (!Value) { std::cerr << Message << '\n'; std::exit(1); }
}

int main()
{
    const auto Shut = [](const char*) { return true; };
    const auto Open = [](const char*) { return false; };
    const auto OnlyOpen = [](std::string Id) { return [Id](const char* Leaf) { return Id != Leaf; }; };
    static_assert(Index("ROOM-1-01") == Entry && Index("ROOM-1-03") == Living && Index("ROOM-1-12") == Garage);
    static_assert(Index("ROOM-DRESSING") == Dressing && Index("EXT-POOL") == -1 && Index("ROOM-1-1") == -1 && Index("ROOM-1-120") == -1);

    // Recorded eyes of the street, terrace and pool views and of the kitchen.
    const unsigned Street = Reach(Exposed(-1001, 2190), Shut), Terrace = Reach(Exposed(-1050, -1070), Shut);
    Check(Street == (Bit(Entry)|Bit(Office)|Bit(StreetRoom)|Bit(PrivateBath)|Bit(Garage)), "street front keeps exactly its own rooms");
    Check((Terrace & (Bit(Living)|Bit(Hall)|Bit(GardenRoom)|Bit(Bedroom)|Bit(Garage))) == (Bit(Living)|Bit(Hall)|Bit(GardenRoom)|Bit(Bedroom)|Bit(Garage)),
        "garden keeps every room behind its glazing and the permanent hall opening");
    Check(!(Terrace & (Bit(Entry)|Bit(Office)|Bit(StreetRoom)|Bit(PrivateBath)|Bit(Dressing)|Bit(Toilet))), "garden cannot see street rooms");
    Check(Reach(Exposed(-426, -660), Shut) == Terrace, "pool sees the same facade");
    Check((Exposed(1500, 1200) & (Bit(Living)|Bit(Bath)|Bit(Technical)|Bit(Office))) == (Bit(Living)|Bit(Bath)|Bit(Technical)|Bit(Office)),
        "the corner keeps both facades");
    Check((Exposed(-1500, 400) & (Bit(StreetRoom)|Bit(GardenRoom)|Bit(Garage))) == (Bit(StreetRoom)|Bit(GardenRoom)|Bit(Garage)),
        "beside the gable neither facade is assumed hidden");

    // Any leaf that is not fully closed carries light onwards.
    Check(Reach(Exposed(-1001, 2190), Open) == All && Reach(Exposed(-1050, -1070), Open) == All, "open doors restore the entire house");
    Check((Reach(Exposed(-1001, 2190), OnlyOpen("DOOR-102-108")) & (Bit(Hall)|Bit(Living))) == (Bit(Hall)|Bit(Living)),
        "an open street room shows the hall and living room beyond it");
    Check(!(Reach(Exposed(-1001, 2190), OnlyOpen("DOOR-103-107")) & (Bit(Living)|Bit(Technical))), "an unrelated door adds nothing");
    Check((Reach(Exposed(-1050, -1070), OnlyOpen("C-BED-CLOSET")) & Bit(Dressing)) != 0, "an open wardrobe stays lit through the bedroom");
    for (const Door& D : Doors) Check(D.A < Count && D.B < Count && D.A != D.B, "valid door edge");

    Check(DistanceOutside(1110, -440, 165) == 0 && DistanceOutside(300, 600, 165) == 0, "kitchen and street room are indoors");
    Check(DistanceOutside(-426, -660, 180) > 500 && DistanceOutside(-1001, 2190, 180) > 1000, "exterior views are outdoors");
    Check(DistanceOutside(300, 300, 1500) > 900, "flight above the roof is outdoors");
    Check(Inside(0, false) && !Inside(30, false) && Inside(30, true) && !Inside(61, true), "threshold does not flicker");
    Check(!FillHidden(400, false) && FillHidden(501, false) && FillHidden(400, true) && !FillHidden(350, true), "fill returns before the door");
    std::cout << Checks << " room light checks passed\n";
}
