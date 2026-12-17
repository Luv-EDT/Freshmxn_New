// THE DEMO'S PROGRESS BAR (owner, Round 42) — one bar in two parts, Virtual career counselling and the
// Psychometric test, each filling as its cards are done, with how many items are left in all. It replaced the
// three step chips. The two parts are equal halves (each fills by its own share); the totals are live — the
// counselling part grows by one card for each thing they did or do.
function DemoProgress({ parts }) {
    const left = parts.reduce((sum, part) => sum + Math.max(part.total - part.done, 0), 0)
    const total = parts.reduce((sum, part) => sum + part.total, 0)
    return (
        <div className="demo-progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={total - left} aria-valuetext={`${left} items left`}>
            <div className="demo-progress-track">
                {parts.map((part) => (
                    <div key={part.label} className="demo-progress-part">
                        <span className="demo-progress-fill" style={{ width: `${part.total ? Math.min(part.done / part.total, 1) * 100 : 0}%` }} />
                    </div>
                ))}
            </div>
            <div className="demo-progress-labels">
                {parts.map((part) => (
                    <span key={part.label} className={part.done >= part.total ? "is-done" : ""}>
                        {part.done >= part.total ? "✓ " : ""}{part.label}
                    </span>
                ))}
            </div>
            <p className="demo-progress-left">{left === 0 ? "All done" : `${left} ${left === 1 ? "item" : "items"} left`}</p>
        </div>
    )
}

export default DemoProgress
