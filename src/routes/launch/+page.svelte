<script lang="ts">
  import { goto } from "$app/navigation";
  import RocketIcon from "$lib/components/icons/RocketIcon.svelte";
  import JellyfinRewindLogo from "$lib/components/JellyfinRewindLogo.svelte";
  import { rewindReport, year } from "$lib/globals";
  import jellyfin from "$lib/jellyfin";
  import { onMount } from "svelte";

  onMount(() => {
    if (!$rewindReport) {
      if (jellyfin.baseurl && jellyfin.user) {
        goto("/loading");
      } else {
        goto("/welcome");
      }
    }
  });
</script>

<div class="p-6 text-center flex flex-col items-center">
  <JellyfinRewindLogo />

  <div class="mt-8">
    <h2>Your Rewind Report is ready!</h2>
    <p>Click the button below to start exploring and reliving.</p>
  </div>

  <div class="info mt-8 text-start flex flex-col gap-2">
    <h4 class="text-xl font-semibold">Before You Launch...</h4>
    <p>
      This is a totally unofficial, AI-written fork of Jellyfin Rewind for {year}. If the
      year isn't over yet, the report only covers what you've played so far.
    </p>
    <!--TODO fix mobile/touchpad For the best Experience we also recommend checking out your Rewind on a PC or Laptop. -->
  </div>

  <button
    class="px-7 py-3 rounded-2xl text-[1.4rem] bg-[#00A4DC] hover:bg-[#0085B2] disabled:bg-[#00A4DC]/30 text-white font-semibold mt-12 flex flex-row gap-4 items-center mx-auto"
    onclick={() => {
      document.documentElement.requestFullscreen();
      goto("/rewind");
    }}
  >
    <span>Launch Jellyfin Rewind</span>
    <RocketIcon />
  </button>
</div>
