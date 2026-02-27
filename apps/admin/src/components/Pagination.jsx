export default function Pagination({ page, totalPages, onPageChange }) {
  if (totalPages <= 1) return null

  const pages = []
  const showStart = page > 3
  const showEnd = page < totalPages - 2

  if (showStart) pages.push(1)
  if (showStart && page > 4) pages.push('...')

  for (let i = Math.max(1, page - 2); i <= Math.min(totalPages, page + 2); i++) {
    if (!pages.includes(i)) pages.push(i)
  }

  if (showEnd && page < totalPages - 3) pages.push('...')
  if (showEnd && !pages.includes(totalPages)) pages.push(totalPages)

  return (
    <div className="flex items-center justify-center gap-1 py-3">
      <button
        type="button"
        onClick={() => onPageChange(page - 1)}
        disabled={page <= 1}
        className="px-3 py-1.5 rounded text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        Prev
      </button>
      {pages.map((p, i) =>
        p === '...' ? (
          <span key={`ellipsis-${i}`} className="px-2 text-slate-400">…</span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange(p)}
            className={`px-3 py-1.5 rounded text-sm ${page === p ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            {p}
          </button>
        )
      )}
      <button
        type="button"
        onClick={() => onPageChange(page + 1)}
        disabled={page >= totalPages}
        className="px-3 py-1.5 rounded text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        Next
      </button>
    </div>
  )
}
