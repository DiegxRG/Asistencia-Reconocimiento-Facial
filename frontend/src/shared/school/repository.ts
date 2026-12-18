import { createDemoData } from './seed';
import type { SchoolData } from './types';
import { upgradePresentation } from './upgrade';

export const storageKey = 'trener.frontend.prototype.v1';
// Reemplazable por un repositorio HTTP cuando se acuerde el contrato del backend.
export const schoolRepository = {
  load(): SchoolData {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return upgradePresentation(createDemoData());
    const parsed = JSON.parse(raw) as SchoolData;
    const arrays = [
      'years',
      'grades',
      'sections',
      'students',
      'enrollments',
      'placements',
      'schedules',
      'scheduleAssignments',
      'calendar',
      'cameras',
      'identities',
      'marks',
      'observations',
      'users',
      'audit',
    ] as const;
    if (
      parsed?.schemaVersion !== 1 ||
      !parsed.institution?.name ||
      arrays.some((key) => !Array.isArray(parsed[key]))
    )
      throw new Error(
        'Los datos locales tienen una versión o estructura incompatible. No se han sobrescrito.',
      );
    return upgradePresentation(parsed);
  },
  save(data: SchoolData) {
    localStorage.setItem(storageKey, JSON.stringify(data));
  },
};
