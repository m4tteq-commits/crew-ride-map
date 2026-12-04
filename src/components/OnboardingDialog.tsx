import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Users, Play, MessageCircle, MapPin } from "lucide-react";
import { getPref, setPref } from "@/lib/device";

const STEPS = [
  { icon: Users, title: "Creează o cameră", text: "Creezi o cameră și trimiți codul sau codul QR prietenilor. Toți cei din cameră se văd pe hartă." },
  { icon: Play, title: "Pornește cursa", text: "Apasă „Pornește cursa” când pleci. Prietenii îți văd poziția și viteza live, iar tu primești indicații spre destinația comună." },
  { icon: MessageCircle, title: "Vorbește fără să scrii", text: "În timpul cursei folosești mesaje rapide și vocale cu butoane mari. Scrisul liber e disponibil doar când stai." },
  { icon: MapPin, title: "Permisiuni", text: "Îți vom cere acces la locație (pentru hartă) și, doar când apeși pe microfon, la microfon. Le poți schimba oricând din setările telefonului." },
];

export function OnboardingDialog() {
  const [open, setOpen] = useState(() => !getPref("onboarded", false));
  const [step, setStep] = useState(0);
  const finish = () => { setPref("onboarded", true); setOpen(false); };
  const s = STEPS[step];
  const Icon = s.icon;
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) finish(); }}>
      <DialogContent className="max-w-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-primary"><Icon className="h-7 w-7" /></div>
        <DialogHeader className="text-center sm:text-center">
          <DialogTitle>{s.title}</DialogTitle>
          <DialogDescription>{s.text}</DialogDescription>
        </DialogHeader>
        <div className="flex justify-center gap-1.5" aria-label={`Pasul ${step + 1} din ${STEPS.length}`}>
          {STEPS.map((_, i) => <span key={i} className={`h-1.5 rounded-full transition-all ${i === step ? "w-6 bg-primary" : "w-1.5 bg-muted"}`} />)}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="ghost" onClick={finish}>Sari peste</Button>
          <Button onClick={() => (step < STEPS.length - 1 ? setStep(step + 1) : finish())}>{step < STEPS.length - 1 ? "Continuă" : "Am înțeles"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
