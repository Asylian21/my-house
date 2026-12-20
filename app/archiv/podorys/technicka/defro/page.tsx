import { ProjectNav } from '@/app/project-nav';
import { Study } from './study';
import '../../../../globals.css';
import './study.css';

export const metadata = { title:'Dom · 1.07 · DEFRO · Výkres na posúdenie',robots:{index:false} };

export default function DefroPage() {
  return <div className="project-app">
    <ProjectNav active="archive" archived/>
    <Study/>
  </div>;
}
