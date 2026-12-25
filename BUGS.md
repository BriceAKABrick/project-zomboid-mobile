# Known issues

## Untested
- **A full horde on a real phone.** v0.1 ran at 120 fps on a Galaxy S26 Ultra. Since v0.2 the worst case draws about three times as many triangles.
- **iPhone Safari** has not been tried on a device.
- **Main Street on a real phone.** It draws up to about 320k triangles without zombies on the build machine.
- **Sound by ear.** The engine, horn, generator and helicopter are new. Sounds run without errors, but nobody has reported on the mix.
- **Balance** comes from automated tests, not from people. Learning speed, material counts, cold, fuel use, crop times and when the power fails are first guesses.

## Open
- Trees on the camera side can cover parts of south backyards; only a window around the survivor is cleared.
- The survivor and zombies pass through open door leaves.
- On very small phones (568 px wide) the hotbar sits over the resting stick; the stick still works anywhere else on the left.
- Zombies do not trip over furniture or each other.
- Built walls have no roof, so a hut outdoors does not keep rain off.
- Zombies feel stakes only while upright and walking; crawling or climbing ones pass over.
- You cannot attack your own walls. Take them down from Make, Nearby.
- Nothing burns: a campfire beside a wooden wall is safe.
- Keepsakes have no use.
- You cannot shoot or use the trunk from the driver's seat.
- Cars drive over bushes, picket fences do stop them, and they do not damage walls you built.
- Loose props (carts, bins) do not move when hit by a car.
- A generator indoors is simply refused; there are no fumes to model.
- The fire station has no engine in its bay.
- Weeds appear in stages (days 10, 25 and 50), not gradually.
- Zombies outside about 100 m have no path to you and will not come until something draws them closer.
