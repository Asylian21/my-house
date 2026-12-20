import { TwinStudio } from '../twin-studio';
import { ACTIVE_DESIGN } from '@/lib/twin-design-selection';
import { INTERIOR_ROOMS } from '@/lib/twin-interior';
import { requireActiveDesign, type DesignPageProps } from '../active-design-route';
import '../globals.css';
import './preview.css';

export function generateMetadata() {
  return {
    title: `Dom · Hlavný návrh C / ${ACTIVE_DESIGN.heatingLayout} / ${ACTIVE_DESIGN.livingLayout} · 3D`,
    description: 'Prehliadka hlavného návrhu domu: dispozícia C, technická miestnosť B a obývacia zóna B.',
  };
}

export default async function DesignPreview({searchParams}: DesignPageProps) {
  await requireActiveDesign('/3d', searchParams);
  const {room,view} = await searchParams;
  const initialRoomId = INTERIOR_ROOMS.find(item => item.number === room)?.id;
  const siteView = !initialRoomId && (view === 'side-entry' || view === 'firewood' || view === 'kylie') ? view : undefined;
  return <TwinStudio key={initialRoomId ?? siteView ?? 'main-design'} design={ACTIVE_DESIGN}
    initialRoomId={initialRoomId} initialSiteView={siteView}/>;
}
