import { useEffect, useRef, useState } from "react"
import { MI_ITEMS, MI_SCALE } from "../Assessment/moduleItems"

// WHAT YOU'RE DRAWN TO (owner, Round 33) — one real "what you are drawn to" statement per intelligence,
// worded as in the full assessment. One statement says little on its own, so these are a taste: the result
// shows each as "about 20% measured", and they are never carried into the real assessment.
// The ids must match Backend/demo/demoTaste.js MI_DEMO_ITEMS (a fixture checks).
//
// Round 42 (owner): one flashcard per statement — a tap answers it and the next one comes up; Back goes over
// an answer again.
export const DEMO_MI_ITEMS = ["MI_V1", "MI_L1", "MI_S3", "MI_M2", "MI_B3", "MI_N2", "MI_E1"]

function DemoMi({ answers, onChange, onNext, onCard }) {
    const items = DEMO_MI_ITEMS.map((id) => MI_ITEMS.find((item) => item.id === id)).filter(Boolean)
    const [current, setCurrent] = useState(answers || {})
    const [card, setCard] = useState(0)
    const advance = useRef(null)
    const done = items.every((item) => current[item.id])
    const item = items[card]

    useEffect(() => { if (onCard) onCard(card) }, [card, onCard])
    useEffect(() => () => clearTimeout(advance.current), [])

    const pick = (id, value) => {
        const next = { ...current, [id]: value }
        setCurrent(next)
        onChange(next)
        // a short pause so the choice is seen, then the next card
        clearTimeout(advance.current)
        if (card < items.length - 1) advance.current = setTimeout(() => setCard((at) => Math.min(at + 1, items.length - 1)), 280)
    }

    return (
        <section className="demo-step">
            <h2>What you're drawn to</h2>
            <p className="demo-lead">How much is each statement like you? There are no right answers.</p>
            {item && (
                <div key={item.id} className="demo-card" role="radiogroup" aria-labelledby={`demo-mi-${item.id}`}>
                    <p className="demo-card-count">Statement {card + 1} of {items.length}</p>
                    <p className="demo-card-question" id={`demo-mi-${item.id}`}>{item.text}</p>
                    <div className="demo-scale">
                        {MI_SCALE.map((option) => (
                            <label key={option.value} className={`demo-scale-option${current[item.id] === option.value ? " is-on" : ""}`}>
                                <input
                                    type="radio"
                                    name={item.id}
                                    value={option.value}
                                    checked={current[item.id] === option.value}
                                    onChange={() => pick(item.id, option.value)}
                                />
                                {option.label}
                            </label>
                        ))}
                    </div>
                </div>
            )}
            <div className="btn-row demo-card-nav">
                {card > 0 && <button type="button" className="btn btn-ghost" onClick={() => setCard(card - 1)}>Back</button>}
                {card < items.length - 1 && <button type="button" className="btn btn-ghost" disabled={!current[item.id]} onClick={() => setCard(card + 1)}>Next</button>}
                {card === items.length - 1 && (
                    <button type="button" className="btn btn-primary" disabled={!done} onClick={onNext}>
                        Next: a 90-second focus game
                    </button>
                )}
            </div>
        </section>
    )
}

export default DemoMi
