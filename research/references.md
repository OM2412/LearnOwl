# LearnOwl — Research References

## Purpose
Record sources that inform the design.
Research on other tutors does not prove LearnOwl is effective.

## 1. Guardrails and independent learning

Paper:
Generative AI without guardrails can harm learning:
Evidence from high school mathematics.
Bastani et al., PNAS, 2025.

Link:
https://doi.org/10.1073/pnas.2422633122

Relevance:
Examines how AI assistance affects practice and later
performance without assistance.

Our design decision:
- Give progressive hints.
- Ask students to attempt steps.
- Assess a fresh question without help.
- Record assisted and independent performance separately.

Limitation:
Results from this study do not establish LearnOwl's effectiveness.

## 2. AI-generated maths hints

Paper:
ChatGPT-generated help produces learning gains equivalent
to human tutor-authored help on mathematics skills.
Pardos and Bhandari, PLOS ONE, 2024.

Link:
https://doi.org/10.1371/journal.pone.0304013

Finding:
The study found no statistically significant difference
in learning gains between AI-generated and human-authored
help under its tested conditions.

Our design decision:
Use AI to support hint delivery, with reviewed lesson
content and mathematical checks.

Limitation:
This does not mean every generated hint is correct or
that the result applies to our target students.

## 3. Open-source tutoring reference

Project:
OATutor

Repository:
https://github.com/CAHLR/OATutor

Content:
https://github.com/CAHLR/OATutor-Content

What to study:
- Hint sequences.
- Scaffolding.
- Organisation of problems and learning skills.

Our design decision:
Prepare a small reviewed lesson and progressive hints.

Reuse conditions:
Check code and content licenses separately.
Record attribution for any material reused.
Do not copy the full system without understanding it.

## 4. Symbolic mathematics reference

Project:
Compute Engine

Documentation:
https://epsil.dev/compute-engine/

Purpose:
Parsing, symbolic manipulation and evaluation of
mathematical expressions.

Our design decision:
Evaluate it as part of the restricted maths checker.

Limitation:
A symbolic library does not automatically verify a
student's explanation or teaching quality.
We must implement and test our supported operation rules.

## 5. Visual teaching approach

Proposed approach:
Use a balance model for supported linear equations.

Our design decision:
Build reviewed visual templates for:
- Removing equal quantities from both sides.
- Splitting both sides into equal groups.
- Substituting an answer to check equality.

Validation needed:
Check that students understand what objects represent.
Check whether visuals help rather than distract.

## 6. Avatar hypothesis

Hypothesis:
A friendly tutor avatar may make the experience approachable.

Validation needed:
Compare student feedback with and without the avatar.
Keep the learning board readable in both cases.

Do not claim:
- The avatar necessarily improves learning.
- A static portrait is an animated or rigged model.

## 7. Claims we can make before testing

- We are designing a bilingual visual maths tutor.
- The first prototype targets a narrow equation format.
- It will separate mathematical checking from AI explanations.
- It will distinguish assisted work from unaided attempts.

## 8. Claims requiring evidence

- Improved learning outcomes.
- Reduced teacher workload or costs.
- Reliable Hindi/Hinglish speech recognition.
- Accurate misconception diagnosis.
- Better performance than existing tutoring products.

## 9. Research log format

For every additional source, record:
- Title and URL.
- Authors or organisation.
- Publication date.
- Date accessed.
- Relevant finding.
- Study population or technical environment.
- Limitations.
- LearnOwl design decision.
- License, if reusing material.