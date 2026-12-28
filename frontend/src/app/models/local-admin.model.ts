export interface LocalData {
  nume: string;
  tip_local: string;
  specific_culinar: string;
  masiv: string;
  altitudine: number;
  lat: number;
  lng: number;
  program: string;
  pret_mediu: number;
}

export interface LocalRecord extends LocalData {
  id: string;
  owner_id?: string;
}

export interface LocalProposal extends LocalData {
  id: string;
  owner_id: string;
  status: 'in_asteptare' | 'aprobat' | 'respins';
  created_at: string;
  owner_nume?: string | null;
  motiv?: string;
  local_id?: string;
}
