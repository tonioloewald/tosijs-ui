/*
Until 1.23, `importResolver` installed a service worker. A reader who had it keeps it, and it goes on
answering every request under `/lib/` of that site, so the page takes it out.
*/
export async function removeOldWorker(workers) {
    for (const worker of (await workers?.getRegistrations()) ?? [])
        if (worker.active?.scriptURL.endsWith('/import-resolver-worker.js'))
            await worker.unregister();
}



















