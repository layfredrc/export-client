import { describe, expect, it } from 'vitest'
import { emptyClient, formatPhone, highlight, indexClient, mergeImport, phoneKey, search, type Client } from './clients'
import { parseCSV, readClients, toCSV } from './csv'

const mk = (o: Partial<Client>): Client => ({ ...emptyClient(o.id ?? Math.random().toString(36)), ...o })
const list = [
  mk({ id: '1', prenom: 'Yohan', nom: 'Groevius', tel: '+33 6 17 58 45 18', adresse: '4 Rue Daniel Balavoine', ville: 'Fontenay Tresigny' }),
  mk({ id: '2', prenom: 'Rachid', nom: 'Aguercif', tel: '06 14 46 54 80', adresse: '35 Rue Bertaux', ville: 'Fontenay', commentaire: 'Code : 8501A' }),
  mk({ id: '3', prenom: 'Élodie', nom: 'Martin', tel: '0601020304', ville: 'Chaumes' }),
].map(indexClient)

describe('téléphone', () => {
  it('normalise les formats français', () => {
    expect(phoneKey('+33 6 17 58 45 18')).toBe('0617584518')
    expect(phoneKey('0033617584518')).toBe('0617584518')
    expect(formatPhone('+33617584518')).toBe('06 17 58 45 18')
  })
})

describe('recherche', () => {
  const ids = (q: string) => search(list, q).map(c => c.id)
  it('trouve par numéro, quel que soit le format', () => {
    expect(ids('0617584518')).toEqual(['1'])
    expect(ids('+33 6 17')).toEqual(['1'])
    expect(ids('06 14 46')).toEqual(['2'])
  })
  it('trouve par mots, sans accents et dans le désordre', () => {
    expect(ids('elodie')).toEqual(['3'])
    expect(ids('balavoine fontenay')).toEqual(['1'])
  })
  it('cherche aussi les chiffres des commentaires', () => {
    expect(ids('8501')).toEqual(['2'])
  })
  it('trie de A à Z sans recherche', () => {
    expect(ids('')).toEqual(['3', '2', '1'])
  })
})

describe('surlignage', () => {
  it('surligne sans tenir compte des accents', () => {
    expect(highlight('Élodie Martin', 'elo')).toEqual([{ t: 'Élo', hit: true }, { t: 'die Martin', hit: false }])
  })
})

describe('CSV', () => {
  it('lit guillemets, point-virgule et retours à la ligne', () => {
    expect(parseCSV('a;"b;c";"d ""e"""\r\n1;"2\n3";4')).toEqual([['a', 'b;c', 'd "e"'], ['1', '2\n3', '4']])
  })
  it('reconnaît les colonnes de l’export caisse', () => {
    const r = readClients('ID;Prénom;Nom;Téléphone;Addresse;Ville;"Code postal";Commentaire\n42;Yohan;G;"06 17";4 rue X;Fontenay;77610;Maison')
    expect(r.clients[0]).toMatchObject({ id: '42', prenom: 'Yohan', tel: '06 17', adresse: '4 rue X', cp: '77610', commentaire: 'Maison' })
  })
  it('export puis réimport donnent la même chose', () => {
    const back = readClients(toCSV(list)).clients
    expect(back.map(c => [c.id, c.nom, c.tel, c.commentaire])).toEqual(list.map(c => [c.id, c.nom, c.tel, c.commentaire]))
  })
})

describe('fusion d’import', () => {
  it('met à jour par id ou par téléphone, ajoute le reste', () => {
    const r = mergeImport(list, [mk({ id: 'x', tel: '0617584518', commentaire: 'Portail vert' }), mk({ id: 'new', nom: 'Nouveau' })])
    expect(r.added).toBe(1)
    expect(r.updated).toBe(1)
    expect(r.list.find(c => c.id === '1')?.commentaire).toBe('Portail vert')
  })
})
