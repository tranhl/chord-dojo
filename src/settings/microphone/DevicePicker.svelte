<!-- Which input to listen to, once the microphone is on. -->
<script>
  import { mic } from '../../common/audio/mic.svelte.js';

  let { id } = $props();
</script>

<select {id} value={mic.deviceId} onchange={(e) => mic.request(e.currentTarget.value)}>
  {#each mic.devices as device (device.deviceId)}
    <option value={device.deviceId}>{device.label}</option>
  {/each}
</select>
