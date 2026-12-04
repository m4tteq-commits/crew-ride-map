import { QRCodeSVG } from "qrcode.react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Copy, Share2 } from "lucide-react";

interface Props { open: boolean; onOpenChange: (v: boolean) => void; code: string; onShare: () => void; onCopy: () => void }

export function InviteDialog({ open, onOpenChange, code, onShare, onCopy }: Props) {
  const url = `${window.location.origin}/drive/${code}`;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Invită prieteni</DialogTitle>
          <DialogDescription>Prietenul scanează codul cu camera telefonului și intră direct în cameră după conectare.</DialogDescription>
        </DialogHeader>
        <div className="mx-auto rounded-xl bg-white p-4">
          <QRCodeSVG value={url} size={208} level="M" aria-label={`Cod QR pentru camera ${code}`} />
        </div>
        <p className="text-center font-mono text-lg font-bold tracking-wider">{code}</p>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={onCopy}><Copy /> Copiază codul</Button>
          <Button onClick={onShare}><Share2 /> Trimite link</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
