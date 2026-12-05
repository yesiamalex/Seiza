// Seisugbo's own code in the world, loaded by Seiza's world extension hook
// (src/worlds/WorldExtension.tsx) only when the Seisugbo world runs.
//
// The Meiji × UP arts-based research exhibition of 2026, on Seiza's meadow:
// - the lane (Lane.tsx): a model Cebu neighbourhood, with the walking
//   tour's photos on placards along it;
// - the covered court (Court.tsx): each group's art on its own sampayan,
//   and the collage posters on a cork board;
// - boards (Boards.tsx): a welcome by the tent, how the work was made in
//   the hall, and the talkback prompts and the dance in the classroom;
// - a close-up view of any piece, on a screen (Hud.tsx) or in a headset
//   (Xr.tsx);
// - Tala, the guide (guide.ts), who knows the forum, its Urbanity Walk,
//   and how this world was made (knowledge.ts).
import { useEffect, useMemo } from "react";
import { SeatPad } from "../../../src/scene/SeatPad";
import { createBrain } from "../../../src/guides/brain";
import { Guide } from "../../../src/guides/Guide";
import { GuideHud } from "../../../src/guides/GuideHud";
import { openGuide, registerGuides, setGuideWarp } from "../../../src/guides/store";
import { setWorldCeilings, setWorldObstacles } from "../../../src/scene/layout";
import { showWorldOverlay, type WorldSceneProps } from "../../../src/worlds/WorldExtension";
import { boardObstacles, Boards } from "./Boards";
import { Court, COURT_EAVE, courtObstacles } from "./Court";
import { findPath, TALA, TALA_AVATAR, TALA_FACES, TALA_ROUTE } from "./guide";
import { SeisugboHud } from "./Hud";
import { cardTitle, seisugboKnowledge, TOUR_IDS } from "./knowledge";
import { Lane, laneObstacles } from "./Lane";
import { COURT, seisugboSeats, Y } from "./plan";
import { openPiece } from "./viewer";
import { XrViewer } from "./Xr";

/** A card the guide offers: a board, a piece, or the walking
 *  tour's photos from the first. */
function openCard(card: string) {
  if (card === "tour") openPiece(TOUR_IDS[0], TOUR_IDS);
  else openPiece(card);
}

function Hud() {
  return (
    <>
      <SeisugboHud />
      <GuideHud onOpenCard={openCard} cardTitle={cardTitle} />
    </>
  );
}

export function Scene({ warp, getSelfPosition, sit, occupiedSeatId }: WorldSceneProps) {
  const seats = useMemo(seisugboSeats, []);
  useEffect(() => {
    registerGuides([{ id: "tala", name: TALA.name, brain: createBrain(seisugboKnowledge(), TALA) }]);
    showWorldOverlay(<Hud />);
    setWorldObstacles([...laneObstacles(), ...courtObstacles(), ...boardObstacles()]);
    // The covered court: its roof keeps the rain and snow off the art.
    setWorldCeilings([{ rect: { minX: COURT.x0, maxX: COURT.x1, minZ: COURT.z0, maxZ: COURT.z1 }, height: Y + COURT_EAVE }]);
    return () => {
      openPiece(null);
      openGuide(null);
      registerGuides(null);
      showWorldOverlay(null);
      setWorldObstacles([]);
      setWorldCeilings([]);
    };
  }, []);
  useEffect(() => {
    setGuideWarp(warp);
    return () => setGuideWarp(null);
  }, [warp]);

  return (
    <>
      <Lane />
      <Court />
      <Boards />
      <XrViewer />
      {sit && seats.map((seat) => <SeatPad key={seat.id} seat={seat} onSit={sit} occupied={occupiedSeatId === seat.id} />)}
      <Guide id="tala" temperament="cheerful" name={TALA.name} avatarUrl={TALA_AVATAR} stops={TALA_ROUTE} faceAt={TALA_FACES} speed={0.9} pathsOnPatrol getSelfPosition={getSelfPosition} findPath={findPath} />
    </>
  );
}
