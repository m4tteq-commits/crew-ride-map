import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { COLORS, getProfile, saveProfile } from "@/lib/device";
import { cn } from "@/lib/utils";

export function ProfileDialog({ open, onOpenChange, email, memberId, onSaved }: {
  open: boolean; onOpenChange: (v: boolean) => void; email?: string | null; memberId?: string | null; onSaved?: () => void;
}) {
  const p = getProfile();
  const [nickname, setNickname] = useState(p.nickname);
  const [color, setColor] = useState(p.color);

  const save = async () => {
    const n = nickname.trim();
    if (!n) return;
    saveProfile(n, color);
    if (memberId) await supabase.from("members").update({ nickname: n, color }).eq("id", memberId);
    toast.success("Profil salvat");
    onSaved?.();
    onOpenChange(false);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Profilul tău</DialogTitle>
          {email && <DialogDescription>{email}</DialogDescription>}
        </DialogHeader>
        <label className="text-sm font-medium">Nume</label>
        <Input value={nickname} maxLength={20} onChange={(e) => setNickname(e.target.value)} />
        <label className="text-sm font-medium">Culoare pe hartă</label>
        <div className="flex flex-wrap gap-2">
          {COLORS.map((c) => (
            <button key={c} type="button" aria-label={`Culoare ${c}`} onClick={() => setColor(c)}
              className={cn("h-9 w-9 rounded-full border-2 transition", color === c ? "scale-110 border-foreground" : "border-transparent")}
              style={{ backgroundColor: c }} />
          ))}
        </div>
        <Button onClick={save} disabled={!nickname.trim()}>Salvează</Button>
        <Button variant="ghost" className="text-destructive" onClick={signOut}><LogOut className="h-4 w-4" /> Deconectează-te</Button>
      </DialogContent>
    </Dialog>
  );
}
