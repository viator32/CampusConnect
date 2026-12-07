export interface PublicEvent {
  id: string;
  title: string;
  description: string | null;
  date: string;
  time: string;
  location: string | null;
  clubId: string;
  clubName: string;
  status: string;
  visibility: 'PUBLIC';
}
