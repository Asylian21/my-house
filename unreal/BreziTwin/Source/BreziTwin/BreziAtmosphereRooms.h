#pragma once

#include <algorithm>
#include <cmath>

// Pure policy for C/B/B, shared by the native scene and standalone CPU tests.
// A shadowed room lamp has a fixed cost every frame, even when a wall hides all
// of its light. Decide which rooms can be seen before the renderer pays for them.
// Unreal centimetres: +Y is the street, -Y the garden, +X the technical side.
namespace BreziAtmosphereRooms
{
enum Room : unsigned
{
    Entry, Hall, Living, Office, Bath, Toilet, Technical, StreetRoom,
    GardenRoom, Bedroom, PrivateBath, Garage, Dressing, Count
};
constexpr unsigned Bit(Room Value) { return 1u << Value; }
inline constexpr unsigned All = (1u << Count) - 1;

struct Door { const char* Id; Room A, B; };
// Interior leaves of the walking contract. An unknown leaf counts as open.
inline constexpr Door Doors[] = {
    {"DOOR-101-102", Entry, Hall}, {"DOOR-102-104", Entry, Office},
    {"DOOR-102-105", Hall, Bath}, {"DOOR-102-106", Hall, Toilet},
    {"DOOR-103-107", Living, Technical}, {"DOOR-102-108", Hall, StreetRoom},
    {"DOOR-102-109", Hall, GardenRoom}, {"C-HALL-BATH", Hall, PrivateBath},
    {"C-BED-CLOSET", Bedroom, Dressing}, {"C-PRIVATE-BED", Hall, Bedroom},
};

// Outer faces of the main wing and of the living wing.
struct Box { double MinX, MinY, MaxX, MaxY; };
inline constexpr Box Shell[] = {{-876, -40, 1284, 780}, {584, -873, 1284, -40}};
inline constexpr double CeilingZ = 520;

inline double DistanceOutside(double X, double Y, double Z)
{
    double Best = 1.e9;
    for (const Box& B : Shell)
    {
        const double Dx = std::max({B.MinX - X, 0., X - B.MaxX});
        const double Dy = std::max({B.MinY - Y, 0., Y - B.MaxY});
        const double Dz = std::max({-60. - Z, 0., Z - CeilingZ});
        Best = std::min(Best, std::sqrt(Dx*Dx + Dy*Dy + Dz*Dz));
    }
    return Best;
}

// Rooms with an opening whose outer side the eye can be on. The street front
// has no view of the garden openings and the reverse; both ends keep both.
constexpr unsigned Exposed(double X, double Y)
{
    unsigned Result = 0;
    if (Y > 40) Result |= Bit(Entry) | Bit(Office) | Bit(StreetRoom) | Bit(PrivateBath) | Bit(Garage);
    if (Y < 700) Result |= Bit(Living) | Bit(GardenRoom) | Bit(Bedroom) | Bit(Garage);
    if (X > 1200) Result |= Bit(Living) | Bit(Bath) | Bit(Technical);
    if (X < -800) Result |= Bit(Garage);
    return Result;
}

// Light also reaches an exposed room through every leaf that is not fully closed.
template<typename IsClosed> unsigned Reach(unsigned Rooms, IsClosed&& Closed)
{
    for (bool bGrown = true; bGrown;)
    {
        bGrown = false;
        const auto Join = [&](Room A, Room B)
        {
            const unsigned Pair = Bit(A) | Bit(B);
            if ((Rooms & Pair) && (Rooms & Pair) != Pair) { Rooms |= Pair; bGrown = true; }
        };
        Join(Hall, Living); // Permanent opening, no leaf.
        for (const Door& D : Doors) if (!Closed(D.Id)) Join(D.A, D.B);
    }
    return Rooms;
}

// Separate enter and leave distances keep one state while standing on a threshold.
constexpr bool Inside(double Outside, bool bWasInside) { return Outside <= (bWasInside ? 60. : 0.); }
// Under a clear sun, exterior exposure hides the daytime fill completely.
constexpr bool FillHidden(double Outside, bool bWasHidden) { return Outside > (bWasHidden ? 350. : 500.); }

constexpr int Index(const char* Id)
{
    constexpr const char* Ids[] = {"ROOM-1-01", "ROOM-1-02", "ROOM-1-03", "ROOM-1-04", "ROOM-1-05", "ROOM-1-06",
        "ROOM-1-07", "ROOM-1-08", "ROOM-1-09", "ROOM-1-10", "ROOM-1-11", "ROOM-1-12", "ROOM-DRESSING"};
    for (int Row = 0; Row < int(Count); ++Row)
    {
        const char* A = Id;
        const char* B = Ids[Row];
        while (*A && *A == *B) { ++A; ++B; }
        if (*A == *B) return Row;
    }
    return -1;
}
}
