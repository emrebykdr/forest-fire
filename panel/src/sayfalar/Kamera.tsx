import { useState } from "react"
import { Camera as Ikon, ExternalLink } from "lucide-react"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Bos, SayfaBaslik } from "@/components/ortak"
import { useCanli } from "@/lib/veri"
import { saat } from "@/lib/bicim"

export default function Kamera() {
  const { durum } = useCanli()
  const adres = durum?.kamera?.replace(/\/$/, "") ?? ""
  const [foto, setFoto] = useState<{ url: string; t: number } | null>(null)
  const [yayin, setYayin] = useState(true)
  const yayinUrl = adres ? `${adres.replace(/:\d+$/, "")}:81/yayin` : ""

  return (
    <>
      <SayfaBaslik
        baslik="Kamera"
        aciklama="ESP32-CAM kutusunun canlı görüntüsü. Yüksek düzeyli alarmda görsel doğrulama için kullanılır."
      />
      {!adres ? (
        <Bos>
          <div className="space-y-2">
            <Ikon className="mx-auto size-6" />
            <p>Kamera adresi verilmedi.</p>
            <p>
              Sunucuyu kameranın adresiyle başlatın:{" "}
              <code className="font-mono text-foreground">python panel_sunucu.py --kamera http://192.168.4.20</code>
            </p>
          </div>
        </Bos>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Canlı yayın</CardTitle>
              <CardDescription className="font-mono">{yayinUrl}</CardDescription>
              <CardAction>
                <Button variant="outline" size="sm" onClick={() => setYayin((y) => !y)}>
                  {yayin ? "Durdur" : "Başlat"}
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent>
              <div className="flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-black">
                {yayin ? (
                  <img src={yayinUrl} alt="ESP32-CAM canlı görüntü" className="h-full w-full object-contain" />
                ) : (
                  <span className="text-sm text-muted-foreground">Yayın durduruldu</span>
                )}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Fotoğraf</CardTitle>
              <CardDescription>{foto ? `Çekildi: ${saat(foto.t)}` : "Tek kare, yüksek çözünürlük"}</CardDescription>
              <CardAction>
                <Button size="sm" onClick={() => setFoto({ url: `${adres}/foto?t=${Date.now()}`, t: Date.now() })}>
                  Çek
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-muted">
                {foto ? (
                  <img src={foto.url} alt="ESP32-CAM fotoğraf" className="h-full w-full object-contain" />
                ) : (
                  <span className="text-xs text-muted-foreground">Henüz fotoğraf yok</span>
                )}
              </div>
              <a
                href={adres}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                Kameranın kendi sayfası <ExternalLink className="size-3" />
              </a>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  )
}
