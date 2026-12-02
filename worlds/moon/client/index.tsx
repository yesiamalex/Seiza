// Seiza Moon (moon.seiza.cc): "Tonight we Seiza Moon". A small research
// base on the Moon: walk the regolith in a sixth of Earth's gravity, look
// up at the Earth, step into the habitat and the greenhouse, and ask Mira,
// the base's caretaker, about any of it. Its ground, sky, and lights are
// all its own (world.json `space` and `gravity`).
import { useCallback, useEffect, useMemo, useRef } from "react";
import { Guide } from "../../../src/guides/Guide";
import { GuideHud } from "../../../src/guides/GuideHud";
import { createBrain } from "../../../src/guides/brain";
import { registerGuides, setGuideWarp } from "../../../src/guides/store";
import { L, useLang } from "../../../src/i18n/lang";
import { setGround, setWorldObstacles } from "../../../src/scene/layout";
import { SeatPad } from "../../../src/scene/SeatPad";
import { encodeAvatarSpec, DEFAULT_AVATAR_SPEC } from "../../../src/avatar/designer/avatarSpec";
import { showWorldOverlay, type WorldSceneProps } from "../../../src/worlds/WorldExtension";
import { MoonScene } from "./MoonScene";
import { Helmets, setHelmetWearer } from "./Helmets";
import { Rover, RoverPad } from "./Rover";
import { useMediaQuery } from "../../../src/ui/useMediaQuery";
import { addonSeats } from "../../../src/addons/avatars";
import { MIRA, moonKnowledge } from "./knowledge";
import { DOMES, MoonGround, moonObstacles, moonSeats } from "./moon";

const MIRA_LOOK = encodeAvatarSpec({
  ...DEFAULT_AVATAR_SPEC,
  skin: "#d9a07a",
  hairStyle: "ponytail",
  hairColor: "#1f1a17",
  top: "longsleeve",
  topColor: "#e9e7e2",
  bottom: "pants",
  bottomColor: "#e9e7e2",
  shoeColor: "#7d838a",
  accessories: ["headphones"],
  accessoryColor: "#e07a3f",
});

const hab = DOMES[0];
/** Mira's round: outside the habitat's airlock, to the flag, and back. */
const MIRA_STOPS = [
  { at: [2.2, 0, hab.z + hab.r + 4.2] as [number, number, number], wait: 9000 },
  { at: [5.2, 0, 4.6] as [number, number, number], wait: 6000 },
];

function Hud() {
  useLang();
  // A touch screen has no keys to drive with: the rover's own pad, while you're at the wheel.
  const touch = useMediaQuery("(pointer: coarse)");
  return (
    <>
      <GuideHud tagline={L("Tonight we Seiza Moon! · talks in English and Japanese", "今夜は月でセイザ!· 日本語と英語で話せます")} />
      <RoverPad touch={touch} getOut={() => addonSeats.stand()} />
    </>
  );
}

export function Scene({ warp, getSelfPosition, sit, occupiedSeatId, players, selfId }: WorldSceneProps) {
  useLang();
  useEffect(() => {
    setGround(new MoonGround());
    setWorldObstacles(moonObstacles());
    registerGuides([{ id: "mira", name: MIRA.name, brain: createBrain(moonKnowledge(), MIRA) }]);
    showWorldOverlay(<Hud />);
    return () => {
      setGround(null);
      setWorldObstacles([]);
      registerGuides(null);
      showWorldOverlay(null);
    };
  }, []);
  useEffect(() => {
    setGuideWarp(warp);
    return () => setGuideWarp(null);
  }, [warp]);
  const seats = useMemo(moonSeats, []);
  // Where everyone is (you first), for the airlocks' doors.
  const playersRef = useRef(players);
  playersRef.current = players;
  const people = useCallback((): [number, number][] => {
    const [x, , z] = getSelfPosition();
    const out: [number, number][] = [[x, z]];
    for (const [id, p] of Object.entries(playersRef.current)) if (id !== selfId) out.push([p.position[0], p.position[2]]);
    return out;
  }, [getSelfPosition, selfId]);
  const others = useMemo(() => Object.keys(players).filter((id) => id !== selfId), [players, selfId]);
  return (
    <>
      <MoonScene people={people} />
      <Helmets ids={others} />
      <Rover sit={sit} occupiedSeatId={occupiedSeatId} players={players} selfId={selfId} />
      {sit && seats.map((seat) => <SeatPad key={seat.id} seat={seat} onSit={sit} occupied={occupiedSeatId === seat.id} />)}
      <Guide
        id="mira"
        name={MIRA.name}
        role={L("base caretaker", "基地の管理人")}
        avatarUrl={MIRA_LOOK}
        stops={MIRA_STOPS}
        speed={0.7}
        chatter={[
          { ja: "ジャンプしてみて。ふわっとするよ。", en: "Try a jump. You'll float." },
          { ja: "見上げて。あれが地球。", en: "Look up. That's Earth." },
          { ja: "外は音がしないの。空気がないから。", en: "It's silent out here: there's no air to carry sound." },
          { ja: "温室のトマト、もうすぐ食べごろ。", en: "The greenhouse tomatoes are nearly ripe." },
        ]}
        speak
        getSelfPosition={getSelfPosition}
        onAvatar={(vrm) => setHelmetWearer("mira", vrm)}
      />
    </>
  );
}
