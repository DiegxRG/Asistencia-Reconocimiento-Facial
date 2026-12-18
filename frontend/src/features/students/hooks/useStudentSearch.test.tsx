import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStudentSearch } from './useStudentSearch';
import type { StudentSearchRequest, StudentSearchResult } from '../data/studentSearch';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
describe('consultas de estudiantes', () => {
  it('espera 250 ms y consulta únicamente el último texto escrito', async () => {
    const source = { search: vi.fn(async () => ({ items: [], hasMore: false })) };
    const { rerender, result } = renderHook(
      ({ query }) => useStudentSearch(source, query, '2026'),
      { initialProps: { query: 'd' } },
    );
    await act(() => vi.advanceTimersByTimeAsync(150));
    rerender({ query: 'di' });
    await act(() => vi.advanceTimersByTimeAsync(150));
    rerender({ query: 'die' });
    await act(() => vi.advanceTimersByTimeAsync(249));
    expect(source.search).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(source.search).toHaveBeenCalledTimes(1);
    expect(source.search).toHaveBeenCalledWith(
      expect.objectContaining({ query: 'die', limit: 10 }),
    );
    expect(result.current.pending).toBe(false);
  });
  it('cancela consultas y descarta respuestas anteriores aunque el origen ignore la cancelación', async () => {
    const waiting: {
      request: StudentSearchRequest;
      resolve: (value: StudentSearchResult) => void;
    }[] = [];
    const source = {
      search: vi.fn(
        (request: StudentSearchRequest) =>
          new Promise<StudentSearchResult>((resolve) => waiting.push({ request, resolve })),
      ),
    };
    const { rerender, result, unmount } = renderHook(
      ({ query }) => useStudentSearch(source, query, '2026'),
      { initialProps: { query: 'di' } },
    );
    await act(() => vi.advanceTimersByTimeAsync(250));
    rerender({ query: 'ana' });
    expect(waiting[0].request.signal?.aborted).toBe(true);
    expect(result.current.result).toBeUndefined();
    await act(() => vi.advanceTimersByTimeAsync(250));
    await act(async () => {
      waiting[1].resolve({
        items: [{ student: { id: 'ana', code: 'A', name: 'Ana' } }],
        hasMore: false,
      });
    });
    await act(async () => {
      waiting[0].resolve({
        items: [{ student: { id: 'diego', code: 'D', name: 'Diego' } }],
        hasMore: false,
      });
    });
    expect(result.current.result?.items[0].student.id).toBe('ana');
    unmount();
    expect(waiting[1].request.signal?.aborted).toBe(true);
  });
  it('permite reintentar tras un error y suspende consultas cuando hay selección', async () => {
    const source = {
      search: vi
        .fn()
        .mockRejectedValueOnce(new Error('Sin conexión'))
        .mockResolvedValue({ items: [], hasMore: false }),
    };
    const { result, rerender } = renderHook(
      ({ enabled }) => useStudentSearch(source, '', '2026', enabled),
      { initialProps: { enabled: true } },
    );
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(result.current.error).toBe('Sin conexión');
    act(() => result.current.retry());
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(result.current.error).toBeUndefined();
    expect(result.current.pending).toBe(false);
    rerender({ enabled: false });
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(source.search).toHaveBeenCalledTimes(2);
  });
});
