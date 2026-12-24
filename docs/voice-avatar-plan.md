# LearnOwl — Voice and Avatar Plan

## 1. Goal

Deliver short, understandable explanations with captions,
a friendly avatar and synchronised learning visuals.

Voice must support Hindi/Hinglish and English.
Do not claim accurate lip-sync until tested.

## 2. Voice candidate

First candidate:
Gemini TTS.

Select the final voice after listening tests and checking
API availability, quota and cost.

Desired delivery:
- Warm and patient.
- Clear Indian-language pronunciation.
- Moderate pace.
- Brief pauses around mathematical operations.
- No exaggerated excitement or background music.

Use a preset voice initially.
The tutor portrait does not imply a cloned personal voice.

## 3. Audition script

Generate each candidate voice reading the same samples.

### Hindi
“समीकरण के दोनों पक्ष बराबर हैं।
बाएँ पक्ष से तीन घटाएँगे, तो दाएँ पक्ष से भी तीन घटाना होगा।”

### Hinglish
“Dono sides equal hain.
Left side se three subtract karoge,
toh right side se bhi three subtract karna hoga.”

### English
“Two identical boxes together have a value of eight.
What is the value of one box?”

### Mathematical notation
Display:
2x + 3 = 11

Speak:
“Two times x, plus three, equals eleven.”

### Operation
Display:
2x = 8 → x = 4

Speak:
“Divide both sides by two.
That leaves x equals four.”

### Correction
“Let’s check your answer by putting it back
into the original equation.”

## 4. Voice evaluation

For every candidate, record:
- Exact voice and model identifier.
- Language and script used.
- Pronunciation errors.
- Missing or altered words.
- Naturalness and clarity.
- Time until playable audio is available.
- Audio duration.
- Actual usage cost, if available.
- Listener comments.

Repeat samples to check consistency.
Do not select a voice using English alone.

Reject output that changes numbers, signs or meaning.

## 5. Maths-to-speech preparation

Maintain separate representations:
- Equation displayed on the board.
- Spoken wording.
- Caption wording.

Generate these from the same validated mathematical step.

Do not send raw notation to speech generation and assume
that it will always be pronounced correctly.

Try Hindi script and Roman Hinglish separately.
Keep the version students find clearer.

## 6. Avatar assets

The existing portrait is a static concept.

For a layered 2D avatar, prepare:
- Base face and body.
- Separate eye and eyelid layers.
- Separate mouth artwork.
- Open and closed eye states.
- Neutral, closed and several open mouth shapes.
- Subtle cosmic outline.
- Consistent positions and dimensions.

The face beneath movable features must be prepared so that
the original eyes or mouth do not remain visible underneath.

## 7. Avatar states

IDLE:
Neutral face and occasional blinking.

LISTENING:
Small visual indicator when microphone capture is active.

THINKING:
Quiet status indicator while waiting for a response.

SPEAKING:
Animate mouth from actual audio playback.

PAUSED:
Stop mouth motion and preserve the explanation position.

ERROR:
Return to neutral and show a useful text message.

Do not imply the avatar is listening when recording is off.

## 8. Animation method

First implementation:
Use local animation for blinking and subtle movement.
Use audio amplitude for approximate mouth opening.

Limitations:
Amplitude-driven motion is not phoneme-accurate lip-sync.
A still PNG cannot provide facial movement by itself.

Optional upgrade:
Use a rigged 3D model and validated viseme alignment.
Confirm Hindi/Hinglish compatibility before adopting it.

## 9. Voice and visual coordination

Split explanations into short teaching segments.

For each segment, define:
- Validated spoken text.
- Caption.
- Visual action.
- Starting board state.
- Explanation version.

Start visual actions from real playback events.
Do not use guessed word timings for critical maths operations.

Stop or a new attempt must cancel:
- Current audio.
- Pending explanation segments.
- Old visual callbacks.

Ignore responses belonging to an outdated explanation version.

## 10. Failure behaviour

If voice fails:
Keep captions and visual controls usable.

If the avatar fails:
Keep the lesson working.

If the network is slow:
Show status and allow cancellation.

Never substitute an unrelated cached explanation.

## 11. Voice input

Add push-to-talk after the typed learning flow works.

Before submission:
- Show the recognised transcript.
- Allow editing.
- Ask for confirmation if the equation is ambiguous.

Transcription errors must not be recorded as conceptual errors.

Wispr Flow may help with development dictation.
Do not assume it provides an embeddable application API.

## 12. Acceptance criteria

- No observed number or operation changes in reviewed samples.
- Captions match the intended explanation.
- Mouth stops when audio stops.
- Blinking does not interfere with reading.
- Stop and replay work reliably.
- New attempts cannot trigger old narration or animation.
- The full lesson remains usable without sound or avatar.