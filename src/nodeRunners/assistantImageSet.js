/** Serial, single-submission jobs. Save each success before starting the next; never replay failures. */
export async function runAssistantImageSet({ jobs, beforeEach, generate, save, progress }) {
  let completed = 0;
  try {
    for (const [index, job] of jobs.entries()) {
      await beforeEach(job, index);
      progress({ completed, total: jobs.length, label: job.label });
      const images = await generate(job, index);
      if (!Array.isArray(images) || images.length !== 1 || !images[0]?.url) throw new Error("The provider did not return exactly one saved image for this shot. Check History before generating again.");
      await save(images, job, index);
      completed++;
    }
    return { completed };
  } catch (error) {
    throw new Error(`${completed} of ${jobs.length} images saved. Remaining images were not submitted; no request was retried. ${error.message}`, { cause: error });
  }
}
