import { useState } from "react"
import ResumeAttach from "../ResumeAttach"
import { readResumeForDemo } from "../../apiCall/resumeApi"

// GOT A RÉSUMÉ? (owner, Round 37) — its own page, right after the first name. The file is read once to fill
// in a few answers on the next page (the past and present boxes); they can change any of them, and the
// résumé is not kept. Skipping is just as fine.
function DemoResume({ token, onFound, onNext }) {
    const [found, setFound] = useState(0)

    return (
        <section className="demo-step demo-resume">
            {/* Round 43 (owner): a short heading, the button centred, and it's fine to go on without one */}
            <h2>Got a résumé?</h2>
            <p className="demo-lead">
                Attach it and we'll fill in a few answers for you — change or remove any of them.
                We delete your résumé as soon as it's read. Not handy right now? Just continue without it.
            </p>
            <ResumeAttach
                read={(payload) => readResumeForDemo({ token, ...payload })}
                onRead={(lists) => {
                    const added = onFound(lists)
                    setFound(added)
                    return added
                }}
                title={null}
                // Round 47 (owner): say where they'll find what was read, that it is already added, and what they can do
                addedNote={(added) => `We found ${added} activities in your résumé. They're already added for you in the next two questions — keep them, remove any with ×, or add more of your own.`}
            />
            <div className="btn-row demo-resume-next">
                <button type="button" className="btn btn-primary tap" onClick={onNext}>{found > 0 ? "Continue" : "Continue without a résumé"}</button>
            </div>
        </section>
    )
}

export default DemoResume
