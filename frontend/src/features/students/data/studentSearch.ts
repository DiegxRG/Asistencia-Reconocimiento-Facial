import type { SchoolData, Student } from '../../../shared/school/types';

export type StudentCandidate = { student: Student; enrollmentId?: string };
export type StudentSearchRequest = {
  query: string;
  yearId: string;
  limit: number;
  signal?: AbortSignal;
};
export type StudentSearchResult = { items: StudentCandidate[]; hasMore: boolean };
export type StudentSearchSource = {
  search: (request: StudentSearchRequest) => Promise<StudentSearchResult>;
};
export const normalizeSearch = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
const compact = (text: string) => normalizeSearch(text).replace(/\s+/g, '');

// Adaptador local. El contrato permite sustituirlo por HTTP sin cambiar el selector.
export function createLocalStudentSearchSource(
  data: Pick<SchoolData, 'students' | 'enrollments'>,
): StudentSearchSource {
  const enrollmentByYear = new Map<string, Map<string, string>>();
  for (const enrollment of data.enrollments) {
    if (!enrollmentByYear.has(enrollment.yearId))
      enrollmentByYear.set(enrollment.yearId, new Map());
    enrollmentByYear.get(enrollment.yearId)!.set(enrollment.studentId, enrollment.id);
  }
  const records = data.students
    .map((student, index) => ({
      student,
      index,
      created: Date.parse(student.createdAt || '') || 0,
      code: compact(student.code),
      document: compact(student.documentNumber || ''),
      words: normalizeSearch(student.name).match(/[\p{L}\p{N}]+/gu) || [],
    }))
    .sort((a, b) => b.created - a.created || b.index - a.index);
  return {
    async search({ query, yearId, limit, signal }) {
      if (signal?.aborted) throw new DOMException('Búsqueda cancelada', 'AbortError');
      const term = normalizeSearch(query),
        codeTerm = compact(query),
        words = term.match(/[\p{L}\p{N}]+/gu) || [];
      const cap = Math.min(
        term ? 10 : 5,
        Math.max(1, Number.isFinite(limit) ? Math.floor(limit) : 5),
      );
      const enrolled = enrollmentByYear.get(yearId);
      const items: StudentCandidate[] = [];
      let hasMore = false;
      for (const record of records) {
        const enrollmentId = enrolled?.get(record.student.id);
        if (!term && enrollmentId) continue;
        if (
          term &&
          !(
            record.code.startsWith(codeTerm) ||
            Boolean(record.document && record.document.startsWith(codeTerm)) ||
            Boolean(
              words.length &&
              words.every((word) => record.words.some((name) => name.startsWith(word))),
            )
          )
        )
          continue;
        if (items.length === cap) {
          hasMore = true;
          break;
        }
        items.push({ student: record.student, enrollmentId });
      }
      if (signal?.aborted) throw new DOMException('Búsqueda cancelada', 'AbortError');
      return { items, hasMore };
    },
  };
}
