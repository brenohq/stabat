import { useEffect, useRef, useState } from "react";
import { Button, SwapLabel } from "../../ui";
import { Field, KeyPicker } from "../controls";
import { WrittenBoard } from "../WrittenBoard";
import type { EarContext } from "../types";
import { beating } from "../../../audio/sfx";
import { useDrones } from "../../../hooks/useDrones";
import { useEarDebug, useStationKeys } from "../../../hooks/useEarStation";
import { concertTonic, degreeNote, type ConcertKey } from "../../../lib/studies/ear/transposition";
import { frequency } from "../../../lib/studies/notes";

const BEAT_SECONDS = 11;

/** Bordão contínuo na tônica (e a quinta, se quiser) e a demonstração do batimento */
export function DroneStation({ ctx }: { ctx: EarContext }) {
  const drones = useDrones();
  const [withFifth, setWithFifth] = useState(false);
  const [beatOn, setBeatOn] = useState(false);
  const stopBeat = useRef<(() => void) | null>(null);
  const beatTimer = useRef<number | null>(null);
  const notesOf = (k: ConcertKey) => {
    const tonic = concertTonic(k);
    return { tonic, fifth: degreeNote(tonic, "major", 4) };
  };
  const { tonic, fifth } = notesOf(ctx.concertKey);
  const on = drones.isOn("tonic");

  const sound = (k: ConcertKey, tonicOn: boolean, fifthOn: boolean) => {
    const n = notesOf(k);
    drones.set("tonic", tonicOn ? frequency(n.tonic.midi) : null);
    drones.set("fifth", tonicOn && fifthOn ? frequency(n.fifth.midi) : null);
  };
  const endBeat = () => {
    stopBeat.current?.();
    stopBeat.current = null;
    if (beatTimer.current !== null) window.clearTimeout(beatTimer.current);
    setBeatOn(false);
  };
  const toggle = () => {
    endBeat();
    sound(ctx.concertKey, !on, withFifth);
  };
  const demo = () => {
    if (beatOn) return endBeat();
    sound(ctx.concertKey, false, withFifth);
    // uma oitava acima: o batimento fica mais claro numa caixa pequena
    stopBeat.current = beating(frequency(tonic.midi + 12), { glide: BEAT_SECONDS - 3 });
    setBeatOn(true);
    beatTimer.current = window.setTimeout(() => setBeatOn(false), BEAT_SECONDS * 1000);
  };
  useEffect(
    () => () => {
      stopBeat.current?.();
      if (beatTimer.current !== null) window.clearTimeout(beatTimer.current);
    },
    [],
  );

  useStationKeys({ play: toggle });
  useEarDebug("bordao", () => ({ drone: on, fifth: drones.isOn("fifth"), beating: beatOn }));

  const big = "min-h-[52px] rounded-[12px] px-5 !text-[18px]";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <KeyPicker
          value={ctx.concertKey}
          onChange={(k) => {
            ctx.setConcertKey(k);
            if (on) sound(k, true, withFifth);
          }}
        />
        <Field label="Junto com a tônica">
          <Button
            on={withFifth}
            onClick={() => {
              setWithFifth(!withFifth);
              if (on) sound(ctx.concertKey, true, !withFifth);
            }}
          >
            {withFifth ? "Com a quinta" : "Só a tônica"}
          </Button>
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button primary className={`${big} min-w-[200px]`} onClick={toggle} data-testid="ear-play">
          <SwapLabel on={on} onLabel="Desligar o bordão" offLabel="Ligar o bordão" />
        </Button>
        <Button className={big} on={beatOn} onClick={demo} data-testid="ear-beating">
          <SwapLabel on={beatOn} onLabel="Parar o batimento" offLabel="Ouvir o batimento" />
        </Button>
        <span className="ml-auto hidden text-[13px] text-muted lg:block">
          Teclado: <kbd className="font-semibold">espaço</kbd> liga e desliga
        </span>
      </div>
      {beatOn && (
        <p className="rounded-xl bg-accent-soft px-4 py-3 text-[17px]" role="status">
          Dois sons quase iguais: o “uá-uá” vai ficando mais lento até sumir. Quando some, estão afinados.
        </p>
      )}
      <WrittenBoard concert={withFifth ? [tonic, fifth] : [tonic]} label="Bordão" />
    </div>
  );
}
