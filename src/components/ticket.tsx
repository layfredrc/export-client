import { cityLine, formatPhone, fullName, type Client, type Settings } from '@/lib/clients'

type Props = { client: Client; note?: string; settings: Settings; now?: Date }

/**
 * Le ticket tel qu'il sort de l'imprimante. Styles en ligne et en millimètres :
 * le même rendu sert à l'aperçu à l'écran et à l'impression.
 */
export function Ticket({ client: c, note = '', settings: s, now = new Date() }: Props) {
  const w = s.width === '58' ? 58 : 80
  const dashed = '1px dashed #000'
  const box = { border: '1px solid #000', padding: '1.5mm', marginTop: '2mm', whiteSpace: 'pre-wrap' as const }
  const city = cityLine(c)
  return (
    <div
      style={{
        width: `${w}mm`, boxSizing: 'border-box', padding: '2mm 3mm 4mm', background: '#fff', color: '#000',
        fontFamily: '"Share Tech Mono", "Courier New", monospace', fontSize: `${s.font}pt`, lineHeight: 1.25,
      }}
    >
      <div style={{ textAlign: 'center', borderBottom: dashed, paddingBottom: '2mm', marginBottom: '2mm' }}>
        {s.logo && <img src={s.logo} alt="" style={{ display: 'block', maxWidth: '60%', maxHeight: '25mm', margin: '0 auto 1mm', filter: 'grayscale(1)' }} />}
        {s.name && <div style={{ fontSize: '1.35em', fontWeight: 700 }}>{s.name}</div>}
        {s.lines && <div style={{ whiteSpace: 'pre-wrap' }}>{s.lines}</div>}
      </div>
      {s.date && (
        <div style={{ margin: '1mm 0' }}>
          {now.toLocaleDateString('fr-FR')} {now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
        </div>
      )}
      <div style={{ fontSize: '1.45em', fontWeight: 700, margin: '1mm 0' }}>{fullName(c)}</div>
      {c.tel && <div style={{ fontSize: '1.45em', fontWeight: 700, margin: '1mm 0' }}>{formatPhone(c.tel)}</div>}
      {c.adresse && <div style={{ margin: '1mm 0' }}>{c.adresse}</div>}
      {city && <div style={{ margin: '1mm 0', fontWeight: 700 }}>{city}</div>}
      {c.commentaire && <div style={{ ...box, fontWeight: 700 }}>{c.commentaire}</div>}
      {note.trim() && <div style={box}>{note.trim()}</div>}
      {s.footer && (
        <div style={{ textAlign: 'center', borderTop: dashed, marginTop: '3mm', paddingTop: '2mm', fontSize: '0.9em', whiteSpace: 'pre-wrap' }}>
          {s.footer}
        </div>
      )}
    </div>
  )
}
