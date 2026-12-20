import { ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Crosshair, Map as MapIcon, Building2, Gauge, BatteryLow, Car, Bell, Shield, RotateCcw } from "lucide-react";
import { useSettings, PRESETS, applyPreset, activePreset, getSettings, saveSettings, type PresetKey } from "@/lib/settings";
import { toast } from "sonner";
import { convertSpeed, speedUnitLabel } from "@/lib/geo";
import type { MapStyleKey } from "@/components/LiveMap";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  hideSpeed: boolean;
  onHideSpeedChange: (v: boolean) => void;
  speedLimit: number | null;
  onSpeedLimitChange: (v: number | null) => void;
  mapStyle: MapStyleKey;
  onMapStyleChange: (v: MapStyleKey) => void;
  tilted: boolean;
  onTiltedChange: (v: boolean) => void;
}

function Row({ id, label, hint, children }: { id?: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <Label htmlFor={id}>{label}</Label>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function SwitchRow({ id, label, hint, checked, onChange }: { id: string; label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <Row id={id} label={label} hint={hint}><Switch id={id} checked={checked} onCheckedChange={onChange} /></Row>;
}

function SliderRow({ label, hint, value, min, max, step, suffix, onChange }: { label: string; hint?: string; value: number; min: number; max: number; step: number; suffix: string; onChange: (v: number) => void }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Label>{label}</Label>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
        <span className="text-sm font-semibold tabular-nums">{value} {suffix}</span>
      </div>
      <Slider value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} aria-label={label} />
    </div>
  );
}

function Pick<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, string][]; label: string }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as T)}>
      <SelectTrigger className="h-9 w-40" aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent>{options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
    </Select>
  );
}

export function SettingsDialog(p: Props) {
  const { settings: s, update, reset } = useSettings();
  const unit = speedUnitLabel(s.units);

  const section = (value: string, icon: ReactNode, title: string, body: ReactNode) => (
    <AccordionItem value={value}>
      <AccordionTrigger className="text-sm font-semibold">
        <span className="flex items-center gap-2">{icon}{title}</span>
      </AccordionTrigger>
      <AccordionContent className="space-y-5 pt-1">{body}</AccordionContent>
    </AccordionItem>
  );

  return (
    <Dialog open={p.open} onOpenChange={p.onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Setări</DialogTitle>
          <DialogDescription>Precizie, hartă, cursă, alerte și confidențialitate. Se salvează pe acest telefon.</DialogDescription>
        </DialogHeader>

        <div>
          <p className="mb-2 text-sm font-semibold">Presetări rapide</p>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(PRESETS) as PresetKey[]).map((k) => {
              const Icon = k === "urban" ? Building2 : k === "highway" ? Gauge : BatteryLow;
              const on = activePreset(s) === k;
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={on}
                  onClick={() => { saveSettings(applyPreset(getSettings(), k)); toast.success(`Presetare „${PRESETS[k].label}” aplicată`); }}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-center transition-colors ${on ? "border-primary bg-primary/15 text-primary" : "border-border hover:bg-accent"}`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="text-xs font-semibold">{PRESETS[k].label}</span>
                  <span className="text-[10px] leading-tight text-muted-foreground">{PRESETS[k].hint}</span>
                </button>
              );
            })}
          </div>
        </div>

        <Accordion type="multiple" defaultValue={["precision"]}>
          {section("precision", <Crosshair className="h-4 w-4" />, "Precizie GPS", <>
            <Row label="Mod precizie" hint="Precizia maximă consumă mai multă baterie.">
              <Pick label="Mod precizie" value={s.precisionMode} onChange={(v) => update({ precisionMode: v })}
                options={[["battery", "Economie baterie"], ["balanced", "Echilibrat"], ["max", "Precizie maximă"]]} />
            </Row>
            <SliderRow label="Precizie minimă acceptată" hint="Punctele GPS mai imprecise sunt ignorate."
              value={s.maxAccuracyM} min={10} max={100} step={5} suffix="m" onChange={(v) => update({ maxAccuracyM: v })} />
            <Row label="Netezire viteză" hint="Mai puternică = viteză mai stabilă, dar reacționează mai lent.">
              <Pick label="Netezire viteză" value={s.smoothing} onChange={(v) => update({ smoothing: v })}
                options={[["off", "Oprită"], ["light", "Ușoară"], ["strong", "Puternică"]]} />
            </Row>
            <SliderRow label="Prag „oprit”" hint="Sub această viteză se afișează 0."
              value={s.stationaryKmh} min={1} max={10} step={1} suffix="km/h" onChange={(v) => update({ stationaryKmh: v })} />
            <Row label="Trimite poziția" hint="Automat: mai des la viteză, mai rar când stai.">
              <Pick label="Trimite poziția" value={s.writeIntervalS == null ? "auto" : String(s.writeIntervalS)}
                onChange={(v) => update({ writeIntervalS: v === "auto" ? null : Number(v) })}
                options={[["auto", "Automat"], ["2", "La 2 secunde"], ["5", "La 5 secunde"], ["10", "La 10 secunde"]]} />
            </Row>
          </>)}

          {section("map", <MapIcon className="h-4 w-4" />, "Hartă și afișaj", <>
            <Row label="Stil hartă">
              <Pick label="Stil hartă" value={p.mapStyle} onChange={p.onMapStyleChange}
                options={[["dark", "Întunecată"], ["navigation", "Navigație"], ["satellite", "Satelit"]]} />
            </Row>
            <Row label="Unități">
              <Pick label="Unități" value={s.units} onChange={(v) => update({ units: v })}
                options={[["kmh", "km/h · km"], ["mph", "mph · mile"]]} />
            </Row>
            <SwitchRow id="tilt" label="Vedere 3D în timpul cursei" checked={p.tilted} onChange={p.onTiltedChange} />
            <SwitchRow id="rotate" label="Rotește harta după direcție" hint="Direcția de mers e mereu în sus." checked={s.rotateWithHeading} onChange={(v) => update({ rotateWithHeading: v })} />
            <SwitchRow id="follow" label="Urmărește-mă automat" hint="Harta te ține în centru când deschizi camera." checked={s.followSelfDefault} onChange={(v) => update({ followSelfDefault: v })} />
            <SwitchRow id="others-routes" label="Arată traseele prietenilor" checked={s.showOthersRoutes} onChange={(v) => update({ showOthersRoutes: v })} />
            <SwitchRow id="auto-night" label="Hartă de zi / noapte automată" hint="Cu stilul Navigație, harta e luminoasă ziua și întunecată între 20:00 și 7:00." checked={s.autoNightMap} onChange={(v) => update({ autoNightMap: v })} />
            <SwitchRow id="directions" label="Indicații pas cu pas" hint="Următoarea manevră apare în timpul cursei, când ai destinație." checked={s.showDirections} onChange={(v) => update({ showDirections: v })} />
            <SwitchRow id="speed-limit" label="Arată limita de viteză" hint="Când drumul are limita cunoscută." checked={s.showSpeedLimit} onChange={(v) => update({ showSpeedLimit: v })} />
            <SwitchRow id="large-text" label="Text mai mare" hint="Mărește textul din toată aplicația." checked={s.largeText} onChange={(v) => update({ largeText: v })} />
          </>)}

          {section("trip", <Car className="h-4 w-4" />, "Cursă", <>
            <Row label="Oprire automată" hint="Când nu te miști.">
              <Pick label="Oprire automată" value={s.autoStopMin == null ? "never" : String(s.autoStopMin)}
                onChange={(v) => update({ autoStopMin: v === "never" ? null : Number(v) })}
                options={[["5", "După 5 min"], ["10", "După 10 min"], ["20", "După 20 min"], ["never", "Niciodată"]]} />
            </Row>
            <SliderRow label="Rază de sosire" hint="Cât de aproape înseamnă „a ajuns la destinație”."
              value={s.arrivalRadiusM} min={50} max={500} step={25} suffix="m" onChange={(v) => update({ arrivalRadiusM: v })} />
            <SwitchRow id="screen-on" label="Ecran mereu aprins" hint="În timpul cursei." checked={s.keepScreenOn} onChange={(v) => update({ keepScreenOn: v })} />
            <SwitchRow id="background" label="Urmărire cu ecranul blocat" hint="Doar în aplicația instalată pe telefon; în browser ține ecranul aprins." checked={s.backgroundTracking} onChange={(v) => update({ backgroundTracking: v })} />
            <SwitchRow id="save-history" label="Salvează cursele în istoric" checked={s.saveHistory} onChange={(v) => update({ saveHistory: v })} />
          </>)}

          {section("alerts", <Bell className="h-4 w-4" />, "Alerte și notificări", <>
            <SwitchRow id="speed-alert" label="Alertă de viteză" hint="Te avertizăm când depășești limita."
              checked={p.speedLimit != null} onChange={(v) => p.onSpeedLimitChange(v ? 130 : null)} />
            {p.speedLimit != null && (
              <SliderRow label="Limită" value={Math.round(convertSpeed(p.speedLimit, s.units))} min={s.units === "mph" ? 15 : 20} max={s.units === "mph" ? 155 : 250} step={5} suffix={unit}
                onChange={(v) => p.onSpeedLimitChange(s.units === "mph" ? Math.round(v * 1.609344) : v)} />
            )}
            <SwitchRow id="limit-alert" label="Alertă la limita drumului" hint="Te avertizăm când depășești limita drumului curent." checked={s.speedLimitAlert} onChange={(v) => update({ speedLimitAlert: v })} />
            <SwitchRow id="alert-sound" label="Sunet la alertă" checked={s.alertSound} onChange={(v) => update({ alertSound: v })} />
            <SwitchRow id="alert-vibrate" label="Vibrație" checked={s.alertVibrate} onChange={(v) => update({ alertVibrate: v })} />
            <SwitchRow id="n-msg" label="Notificări pentru mesaje" checked={s.notifyMessages} onChange={(v) => update({ notifyMessages: v })} />
            {s.notifyMessages && <div className="space-y-4 border-l-2 border-primary/40 pl-3">
              <p className="text-xs font-semibold text-muted-foreground">În timpul cursei</p>
              <SwitchRow id="n-driving-text" label="Semnalează mesaje text" checked={s.drivingNotifyText} onChange={(v) => update({ drivingNotifyText: v })} />
              <SwitchRow id="n-driving-voice" label="Semnalează mesaje vocale" checked={s.drivingNotifyVoice} onChange={(v) => update({ drivingNotifyVoice: v })} />
              <SwitchRow id="speak-msg" label="Citește mesajele text cu voce" hint="Nu trebuie să te uiți la ecran." checked={s.speakMessages} onChange={(v) => update({ speakMessages: v })} />
            </div>}
            <SwitchRow id="n-route" label="Schimbări de traseu" checked={s.notifyRouteChanges} onChange={(v) => update({ notifyRouteChanges: v })} />
            <SwitchRow id="n-arrive" label="Prieten ajuns la destinație" checked={s.notifyArrivals} onChange={(v) => update({ notifyArrivals: v })} />
            <SwitchRow id="n-start" label="Prieten a pornit la drum" checked={s.notifyDriverStarted} onChange={(v) => update({ notifyDriverStarted: v })} />
          </>)}

          {section("privacy", <Shield className="h-4 w-4" />, "Confidențialitate", <>
            <SwitchRow id="hide-speed" label="Ascunde viteza mea" hint="Prietenii îți văd poziția, dar nu și viteza." checked={p.hideSpeed} onChange={p.onHideSpeedChange} />
            <SwitchRow id="approx" label="Poziție aproximativă" hint="Prietenii te văd cu o precizie de ~500 m." checked={s.approxLocation} onChange={(v) => update({ approxLocation: v })} />
            <SwitchRow id="hide-stopped" label="Ascunde-mă când nu conduc" hint="Pinul tău dispare de pe hartă după oprirea cursei." checked={s.hideWhenStopped} onChange={(v) => update({ hideWhenStopped: v })} />
          </>)}
        </Accordion>

        <Button variant="outline" onClick={reset} className="w-full">
          <RotateCcw className="h-4 w-4" /> Resetează la valorile implicite
        </Button>
      </DialogContent>
    </Dialog>
  );
}
