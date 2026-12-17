for (const form of document.querySelectorAll("form.logup")) {
  form.addEventListener("submit", async (ev) => {
    const input = form.querySelector("input[type=file]");
    const f = input.files && input.files[0];
    if (!f || typeof CompressionStream !== "function") return;
    ev.preventDefault();
    const stat = form.querySelector(".logstat");
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    stat.textContent = "Packing the log…";
    try {
      const gz = await new Response(f.stream().pipeThrough(new CompressionStream("gzip"))).blob();
      const fd = new FormData(form);
      fd.delete("file");
      fd.append("gz", "1");
      fd.append("rawsize", String(f.size));
      fd.append("file", gz, "Player.log.gz");
      stat.textContent = `Uploading ${(gz.size / 1048576).toFixed(1)} MB…`;
      const res = await fetch(form.action, { method: "POST", body: fd });
      if (res.ok && res.redirected) {
        location.href = res.url;
        return;
      }
      stat.textContent = (await res.text()).slice(0, 300) || "Upload failed (" + res.status + ")";
    } catch (e) {
      stat.textContent = "Upload failed: " + (e && e.message ? e.message : e);
    }
    btn.disabled = false;
  });
}
