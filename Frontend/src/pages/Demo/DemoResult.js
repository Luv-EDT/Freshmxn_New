import { useState } from "react"
import { Modal } from "antd"
import ProfessionCard from "../Report/ProfessionCard"
import DemoPlans from "./DemoPlans"

// THE DEMO REPORT (owner, Round 33) — kept clean: the two careers straight away (no quoted words), each
// a real career card (everything inside: why, the road from where they stand, exams, money, the future);
// a psychometric fold showing exactly how much of each factor the demo measured (an owner exception for the
// demo: "N% measured" beside a word level — never a score) with the rest faded at 0%; a fold on what we did
// differently; what the full program
// adds; then the plans, financial aid and refunds. True numbers only — never a confidence or match figure.
// Round 43 (owner): redesigned to make them curious — less text, one type scale, both careers in one colour.
// Round 44 (owner): one short page — careers, the tap line, the snapshot (score and one line; the rest folds
// under "What we measured — partly"), then one block on what they missed and the one call to action. "What we
// did differently" is a small button under it that opens a popup, so the page ends on the call to action.
const TOTAL_FACTORS = 31

// Round 42 (owner): the report names what the demo didn't reach, to make them curious — one line per group
// the demo didn't touch at all, in the words the factor guide uses
const MISSING_TEASERS = {
    "The four core fundamentals": "how confident you are, how long you stick with things, and how you learn and decide",
    "Personality": "how you work, get along with people and handle pressure",
    "Cognitive abilities": "your memory, short and long term",
    "Areas you feel drawn to": "the rest of the areas that pull you, from emotions to big-picture questions",
    "Traits where no level is better": "how you handle uncertainty, and how firmly you hold on to what you believe",
    "Ways you solve problems": "whether you think in many ideas or narrow to one, alone or with others",
}

function DemoResult({ result }) {
    const { name, careers, details, pointedTo, factors = [], score, you = {} } = result
    const measured = factors.flatMap((group) => group.factors).filter((factor) => factor.measuredPct > 0)
    const measuredRows = factors.flatMap((group) => group.factors.filter((factor) => factor.measuredPct > 0).map((factor) => ({ ...factor, group: group.title })))
    const restRows = factors.flatMap((group) => group.factors.filter((factor) => factor.measuredPct === 0))
    // every group with something the demo didn't measure, and what that part would tell them
    const [differently, setDifferently] = useState(false)
    const missing = factors
        .map((group) => ({ title: group.title, names: group.factors.filter((factor) => factor.measuredPct === 0).map((factor) => factor.name), whole: group.factors.every((factor) => factor.measuredPct === 0) }))
        .filter((group) => group.names.length > 0)

    return (
        <section className="demo-step demo-result">
            <h1>{name}, here's your glimpse.</h1>
            <h2>Two careers your story points to</h2>
            {careers.length === 0 && (
                <p className="demo-lead">Your words didn't point to one of our careers yet — that happens with a few short answers. The full counselling asks about four stages of your life, and finds far more.</p>
            )}
            {careers.length === 1 && <p className="demo-lead">Your words pointed to one career this time — the full counselling finds far more.</p>}
            <div className="match-list demo-careers">
                {/* Round 43 (owner): both careers in the same colour — the number still says which came first */}
                {careers.map(({ entry }, index) => (
                    <div key={entry.professionId} className="demo-career">
                        <ProfessionCard
                            entry={entry}
                            detail={details[entry.professionId]}
                            detailsLoaded
                            journey={you.stage || undefined}
                            you={you}
                            rank={index + 1}
                            topRank={1}
                            switchCost={0}
                        />
                    </div>
                ))}
            </div>
            {/* Round 43 (owner): one line, centred and highlighted, to make them open a career; then one clickable
                line that says why there are only two, and leads to the programs */}
            {careers.length > 0 && <p className="demo-tap">Tap a career — its road, pay and future are inside ↑</p>}
            {/* THE PSYCHOMETRIC SNAPSHOT (owner, Round 44): the score and one line in view; the factors partly
                measured, the ones not measured (blurred) and "What's still missing" fold under one button */}
            <section className="demo-snapshot" aria-label="Your psychometric snapshot">
                <h2>Your psychometric snapshot</h2>
                {score && typeof score.overall === "number" && (
                    <div className="demo-score">
                        <p className="demo-score-number"><strong>{score.overall}</strong><span>/100</span></p>
                        <div className="demo-score-what">
                            <p><strong>Your score on what you attempted</strong></p>
                            <p className="demo-score-parts">
                                {typeof score.puzzles === "number" && <>Puzzles {score.puzzlesRight} of 4</>}
                                {typeof score.puzzles === "number" && typeof score.focus === "number" && " · "}
                                {typeof score.focus === "number" && <>Focus game {score.focus}% accurate</>}
                            </p>
                        </div>
                    </div>
                )}
                <p className="demo-snapshot-note">
                    Just {measured.length} of {TOTAL_FACTORS} factors, and even those only partly measured. We haven't calculated the rest of your factors yet.
                </p>
                <details className="demo-measured">
                    <summary>What we measured — partly</summary>
                    <div className="demo-factor-group">
                        <ul>
                            {measuredRows.map((factor) => (
                                <li key={factor.factor} className="is-measured">
                                    <span className="demo-factor-name">{factor.name} <small>· {factor.group}</small></span>
                                    <span className="demo-factor-level">{factor.level || "—"}</span>
                                    <span className="demo-measure" aria-label={`${factor.measuredPct}% measured`}>
                                        <span style={{ width: `${factor.measuredPct}%` }} />
                                    </span>
                                    <span className="demo-measure-pct">{factor.measuredPct}% measured</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className="demo-factor-group demo-factor-locked">
                        <h3>Not measured yet — {TOTAL_FACTORS - measuredRows.length} factors</h3>
                        <ul aria-label="Factors the full assessment measures">
                            {restRows.map((factor) => (
                                <li key={factor.factor} className="is-faded">
                                    <span className="demo-factor-name">{factor.name}</span>
                                    <span className="demo-measure-pct">0% measured</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                    {missing.length > 0 && (
                        <details className="demo-missing">
                            <summary>What's still missing</summary>
                            <ul>
                                {missing.map((group) => (
                                    <li key={group.title}>
                                        <strong>{group.title}</strong>
                                        <span>{group.whole && MISSING_TEASERS[group.title] ? `Would tell you ${MISSING_TEASERS[group.title]}.` : `Still missing: ${group.names.join(", ").toLowerCase()}.`}</span>
                                    </li>
                                ))}
                            </ul>
                        </details>
                    )}
                </details>
            </section>

            {/* WHAT THEY MISSED (owner, Round 44) — one block: why only two careers, the 3+ hours, and four crisp
                things the full journey gives them; then the one call to action */}
            <section className="demo-next" aria-label="What you missed">
                <p className="demo-next-lead">
                    <strong>The demo showed you just 2 careers</strong> — from 5 minutes and a little about you.
                    The full journey takes <strong>3+ hours</strong>, and finds more careers, sharper ones, and a far deeper you.
                </p>
                <ul className="demo-next-missed">
                    <li>Counselling across <strong>four stages of your life</strong>, not three short questions</li>
                    <li><strong>All {TOTAL_FACTORS} factors</strong>, measured properly — not {measured.length}, partly</li>
                    <li><strong>Every career your story points to</strong>, ranked from 1,000+{typeof pointedTo === "number" && pointedTo > 2 ? ` — yours already pointed to ${pointedTo}` : ""}</li>
                    <li><strong>A mentor</strong> who does the work, one to one</li>
                </ul>
            </section>

            <DemoPlans />
            <button type="button" className="demo-differently" onClick={() => setDifferently(true)}>What we did differently</button>
            <Modal open={differently} title="What we did differently" footer={null} onCancel={() => setDifferently(false)}>
                <p>
                    We started with <strong>your story</strong> — what you've enjoyed, what stuck and why — and let it
                    point to careers first. Only then did we look at your answers to the three tasks, and only to check
                    whether those careers fit the fundamentals they ask for.
                </p>
                <p>
                    Most tests do it the other way round: they score you first and screen careers by marks or
                    intelligence — which skips what you truly care about.
                </p>
            </Modal>
        </section>
    )
}

export default DemoResult
