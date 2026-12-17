# Explore

Explore develops several art directions from one brief, then generates individual images for comparison. It lives next to Preview and Style in the node menu.

## First run

Write a brief, optionally connect assets, and click Explore. Defaults are nine directions, one image each, OpenAI Image 2.6 Flare, medium quality, 2K and 16:9. A new node falls back to an enabled model and its supported format if necessary; saved 2.5 selections upgrade to the matching 2.6 variant while other selections are preserved. The main controls are the brief, model and direction count (one to 25). Expand **Advanced** for Art Direction and Output settings. A connected Text input supplies the brief; disconnect it to return to your local text.

Use **Direction** to tell Explore how the images should relate. Put shared details in **Brief** (or connect a Text node). Direction can also stand alone. For example, attach a Character, set **Batch Size** to 9 and write: "Keep the exact character and wardrobe. Give each shot a different location and action, like a montage from one film." For a more controlled set try: "Keep the bottle and camera fixed. Change only the time of day and the light." Batch Size controls the total even if your text mentions another number.

Direction replaces automatic casting and preset contrast assignments for that batch. The planner writes a separate, complete prompt for each image in one pass. **Review prompts** lets you edit or skip individual shots before rendering. You can find the original batch direction in each result's details. Clear Direction to return to normal exploration. Revise still works on the selected result.

Turn on **Mix Models** beside Image Model to split Batch Size across several enabled image models. Nine directions with three models makes three images each, not 27. Each direction still gets one image. The first model gets the first direction, the next gets the second, and so on in selection order. Ten directions across three models splits 4/3/3. The counts beside the selected models show the split before running. Choose at least one direction per model. Turning off Mix Models keeps the first model.

Aspect Ratio and Resolution offer formats shared by the selection. OpenAI Quality applies only to OpenAI models. Gallery labels and Direction Details identify the model used for each result. A revision uses its parent's model (Direction A for Combine) if still selected, otherwise the first model. You can override the model in Revise without changing your batch mix. Old images and queued work keep their original model settings.

Grade uses the same named presets as Style, defaulting to None. It guides both planning and image generation without changing product/character identity or explicit brand colors. The selected image's direction details include the grade used for that image. Style Family and Grade in Advanced replace the former Style input; describe custom palette requirements in the brief. Changing future settings does not modify old images or their saved prompts.

Choose **Advanced > Creative Task > Realistic Character** to cast different people for a photographic role. Auto also recognizes open portrait briefs. For example, try "A charismatic person in their twenties, natural hair, soft light, gray studio background." Each direction casts one person. Specify anything that must stay the same and leave other traits open. At Creative Range 55, expect distinct faces, natural skin tones, hair and builds within the brief. Explore may pause for editable prompt review before rendering if the planner repeats a long facial description.

Choose **Advanced > Creative Task > Character Design** to explore different designs for a role. For example, try "A shy inventor in a floating city, painted animation." Each direction designs a single character with its own silhouette, features, costume and body language. Use Creative Range to set how far the designs diverge. A Mood Board can guide the medium without fixing an identity. A connected Character preserves identity and wardrobe; Image / Product also locks staging and composition. Use Revise to develop a favorite instead of casting a new character.

Auto interprets the brief. Photographic work uses cinematic/editorial craft; logos and other graphic work use graphic design criteria rather than forcing a photographic film treatment.

Style Family and Grade each offer **Random**, independently of Auto/None or a specific preset. A new batch assigns different named looks before planning, reusing each family/grade only after cycling through its available pool. Random style choices avoid presets that deliberately change anatomy, wardrobe or subject matter. The resolved look is saved with each image and appears in Direction Details; it does not change when future settings change. Push Further can explore fresh random looks. More Like This and Refine retain their parent's resolved look when the selector is still Random, and Resume never rerolls an unfinished batch. Explicit fixed selections still apply.

**Explore Mode** sits in Advanced and defaults on. On asks for eclectic, clearly distinct professional treatments within the brief's constraints. Off asks for restrained, faithful variations; it does not cancel a deliberately selected Random style or grade. Neither mode authorizes changes to attached image content. Random selection is local and adds no extra planning calls or image generations.

With Explore Mode on, a fixed style now defines the medium, not a repeated recipe. Each new direction receives a contrasting camera/viewpoint, framing, staging, light, palette and material strategy before the single planning call. The planner turns these into coherent concepts specific to the brief and checks for near-duplicates within its response. At the default Creative Range of 55, the target is a visibly different visual idea, not a minor seed or color variation. Higher range increases the extremity of those choices; lower range stays distinctive but less adventurous.

For example, **Claymation** can explore imposing low-angle miniature photography, graphic overhead views, hard shadows, spare theatrical staging and different palette systems without losing its clay materials. **Cinematic Standard** can explore symmetrical formalism, black-and-white suspense and luminous naturalism instead of giving every image the same shallow-focus film treatment. The complete planned composition, lighting, palette and material decisions now accompany every image request. These are generative instructions, not a guarantee that every model will execute every direction perfectly.

Explicit grade, camera, brand-color and brief constraints take priority. Connected Image / Product references still lock scene content and framing, so their contrast strategies stay within lighting, palette, texture and tonal design. Use a text brief or look-only Mood Board when the intent is freely exploring new staging and perspectives. More Like This and Refine remain focused on the selected direction; they do not receive a new random concept. Saved/resumed queues keep their original assignments and prompts. No extra LLM review or automatic paid retries have been added.

## References

- Image / Product: preserve the depicted subjects, count, identity, wardrobe, objects, environment, framing and spatial layout. Explore lighting, grade, texture and rendering treatment on the same content. Only explicit brief/revision changes override the corresponding constraint; this is generative guidance, not a pixel-perfect lock.
- Character: use the locked, selected non-base Character sheet.
- Mood Board: borrow visual treatment, not its depicted subjects or collage layout.
- Camera: use its existing hidden prompts where appropriate to the medium.

Up to eight image references are supported, including parent images when branching. Reference Influence changes how freely mood references are interpreted, not how faithfully an identity or product must be kept.

References has its own collapsible section, independent of Advanced, starting closed whenever the node is opened, including saved nodes. Expansion is local UI state and does not dirty the project or restore an older expanded setting. Each input has a connected-source description box. When collapsed, existing wires converge on one gray anchor; clicking it expands the typed ports for connecting or disconnecting assets. Collapsing never changes the underlying connections or their types.

## Review prompts

With **Review prompts** off, Explore runs through planning and image generation in one go. Turn it on to pay for the plan first and see the proposed prompts before committing to images. Browse by name or arrow, edit the full creative prompt, reset a draft or uncheck Include. The generation button counts only included images. Discard drops the draft, not your previous images or the planning charge.

Approving a saved draft reuses its exact model assignments, resolved looks, format and references, without a new plan. Changes to the connected inputs are for future plans. A rewritten prompt replaces the plan's original scene description, not the image-reference or look controls. Untouched prompts still include the planner's detailed lighting, composition and material choices.

## Develop a direction

Select an image to make it the active output. Double-click opens the standard image viewer. A star saves a favorite in this node. Choose **Revise** to develop one result. The selected image and its saved creative prompt are the starting point, even if the batch brief has changed. For planned revisions, choose Current brief to deliberately use the new text instead. Connected visual references and current look settings still apply. Revisions add new images and leave the source intact.

- **More Like This** is the first option when you open Revise. Above zero strength, one visual planning request examines the selected image and proposes a different edit for each generation. It also considers recent variations of that same image. Choose **Generations** (1 to 25, default 1) to make close variations. All use the same source image and revision model. The count is separate from Batch Size and starts at one for a new source. Results without a saved direction prompt default to Refine instead.
- **Variation Strength** beside Generations controls how much each image changes, not how many you get. Each new source starts at **Moderate** (50) for a prominent change. Use **Off** (0) to reuse the direction without planning, 1-30 for subtle detail, 31-70 for a visible design change, or 71-100 for a bold reinterpretation that keeps the original concept recognizable. In Character Design that could mean a flared coat and a new stance on the same character. A connected Character keeps its wardrobe and identity, so variations focus on pose and expression. A connected Image / Product locks the scene and framing, so the changes target lighting, contrast and texture. Direction Details shows the requested change.
- Refine applies a written adjustment.
- Edit Prompt lets you rewrite the selected image prompt directly and generate a single image without another planning call.
- Push Further develops a bolder child direction.
- Combine uses A as the base. Choose a second image B and describe which qualities to take from each.
- Direction Details shows the creative prompt with a copy action, revision note, links to available parent images, style and grade, art direction and full submitted prompt where available.

Review prompts applies to Refine, Push Further and Combine. Edit Prompt and More Like This go straight to generation once the prompt or variation edits are ready.

New images append to a compact horizontal thumbnail strip. Removing a result removes it from this node only; the local file and History remain. **Images output** is Explore's only output. Connect it to Preview to browse the entire collection at full resolution, retaining direction names. Connecting it to other image inputs uses the selected image.

The former Style input, Selected style output, Style brief output and Advanced Outputs section have been removed. When restoring or importing older graphs, connections on those removed ports are discarded without deleting any nodes, images or saved direction details. Camera/Mood Board and other remaining references and existing Images output connections remain unchanged. New batches no longer read connected Style guidance; unfinished saved queues retain their original prompt snapshots.

## Cost and recovery

Planning defaults to GPT-6.3 Astra on Fal and direct OpenAI, or GPT-6 Astra on Atlas. Image generation uses the existing image providers, output storage and History/Stats. API Cost visibility follows Workspace settings. Planning is billed separately, so the total cost varies. Edit Prompt and More Like This at zero strength can show the image-only estimate.

Images run sequentially. Stop lets the submitted image finish and leaves the rest unsubmitted. Resume uses the saved plan, references and original image settings, not newly edited settings. Successful siblings are never repeated by Resume.

When a request is unconfirmed, check History and the provider before starting a new batch. It may still finish and be billed. **Generate unsent images** runs only the images that never started, using their saved settings. It skips every previously attempted image, leaves the unconfirmed request flagged, and never pays for a second plan. Starting a fresh batch instead requires confirmation and replaces the old queue.

Variations / Direction was replaced by Grade. New explorations generate one image per direction. Only More Like This can generate multiple variations of one direction. Old results remain intact; unfinished legacy queues still resume their original variation counts and settings. New and resumed batches support up to 25 images, including older twelve-image queues.

Explore is currently a manual node. Newt cannot run it autonomously until its multi-request planning and image costs are covered by the agent's approval and budget journal.

## Maintenance

Prompt rules, request construction and result normalization live in `src/explore.js`; provider-independent orchestration in `src/nodeRunners/explore.js`; planning route in `server/routes/explore.js`; UI in `src/components/ExploreNodeBody.jsx`. Update these rules and `test/explore.test.js` together. The isolated `test/browser/explore.html` harness uses mocked providers and bundled media, never paid generations.

Explore-only medium and contrast definitions live in `src/exploreArtDirection.js`. Version 3 requires the backend `exploreArtDirection` capability; restart and refresh to activate it. Existing nodes need not be recreated. `test/exploreArtDirection.test.js` covers style/grade/camera constraints, reference protection, bounded contrast choices, route reconstruction, focused branches and legacy queue preservation. `scripts/verifyExploreArtDirection.mjs` exercises the UI/runner with mocked providers on an isolated Vite server at port 5185 (or `EXPLORE_QA_URL`).
