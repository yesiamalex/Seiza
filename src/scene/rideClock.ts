// The clock rides run on: the chairlift up Mt. Makiling, and a world's own
// trains and buses (Seishore's). Wall time, so every client runs the same
// timetable, but held to one reading per frame (frameClock). Read fresh at
// each call, the train was drawn at one instant and you, riding in it,
// carried to where it was a few milliseconds later, a different gap every
// frame: at speed, centimetres, so the whole carriage shook round your head
// like a cheek on the window. Between frames (and before the first) it
// reads the time now.
const EPOCH = Date.now() / 1000 - performance.now() / 1000;
let frameAt: number | null = null;
export const clock = () => frameAt ?? EPOCH + performance.now() / 1000;
/** Takes this frame's reading (first thing each frame), or lets go of it (null). */
export function frameClock(on: boolean) {
  frameAt = on ? EPOCH + performance.now() / 1000 : null;
}
