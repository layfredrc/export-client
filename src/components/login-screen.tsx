import { useState } from 'react'
import { Loader2, Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ApiError } from '@/lib/api'
import { useStore } from '@/hooks/use-store'

export function LoginScreen() {
  const { login } = useStore()
  const [pw, setPw] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setError('')
    try { await login(pw) } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? 'Mot de passe incorrect.' : err instanceof ApiError && err.fromServer ? err.message : 'Serveur injoignable.')
    } finally { setBusy(false) }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_top,var(--gold-soft),transparent_60%)] p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <img src="/brand-logo.png" alt="Baan Thai" className="mx-auto mb-2 size-24 rounded-2xl shadow-md" />
          <CardTitle className="text-xl">Répertoire clients</CardTitle>
          <CardDescription>Saisissez le mot de passe de l'équipe. Il sera retenu sur ce poste.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="pw">Mot de passe</Label>
              <Input id="pw" type="password" autoFocus autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} aria-invalid={!!error} />
              {error && <p className="text-destructive text-sm" role="alert">{error}</p>}
            </div>
            <Button type="submit" size="lg" disabled={!pw || busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Lock />} Se connecter
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
