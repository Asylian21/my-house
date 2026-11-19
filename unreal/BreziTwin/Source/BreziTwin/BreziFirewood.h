#pragma once

class UWorld;
class UPrimitiveComponent;

// Add the stocked fence-side rack to older cooked copies of the current garden.
void AddBreziFirewoodRack(UWorld& World);

// The same hull is used by runtime-built and editor-imported racks.
UPrimitiveComponent* FindBreziFirewoodHull(UWorld& World);
