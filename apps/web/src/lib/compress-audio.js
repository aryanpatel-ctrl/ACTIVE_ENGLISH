export async function compressAudioToMp3(file, targetKbps = 64) {
  // Load lamejs from CDN if not present to bypass Webpack strict-mode bugs
  if (typeof window !== 'undefined' && !window.lamejs) {
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js';
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }
  const lamejs = window.lamejs;

  if (!lamejs) {
    throw new Error('Failed to load audio compressor');
  }

  // 1. Read file into ArrayBuffer
  const arrayBuffer = await file.arrayBuffer();

  // 2. Decode audio data using browser's AudioContext
  const audioContext = new (window.AudioContext || window.webkitAudioContext)();
  const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

  // 3. Prepare LAME encoder
  // Downsample to 22050 for voice or keep 44100 depending on quality vs size.
  // We'll use 44100 Hz mono for good voice clarity but smaller size
  const numChannels = 1; // force mono
  const sampleRate = audioBuffer.sampleRate;
  const kbps = targetKbps;
  const mp3encoder = new lamejs.Mp3Encoder(numChannels, sampleRate, kbps);
  
  // 4. Mix down to mono and convert to 16-bit PCM
  // We extract the first channel. For true mono mixdown we would average the channels.
  const channelData = audioBuffer.getChannelData(0);
  
  // Convert Float32Array to Int16Array
  const samples = new Int16Array(channelData.length);
  for (let i = 0; i < channelData.length; i++) {
    // scale to 16-bit int
    let s = Math.max(-1, Math.min(1, channelData[i]));
    samples[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
  }

  // 5. Encode to MP3 chunks
  const mp3Data = [];
  const sampleBlockSize = 1152; // LAME standard block size
  
  for (let i = 0; i < samples.length; i += sampleBlockSize) {
    const sampleChunk = samples.subarray(i, i + sampleBlockSize);
    const mp3buf = mp3encoder.encodeBuffer(sampleChunk);
    if (mp3buf.length > 0) {
      mp3Data.push(mp3buf);
    }
  }

  const mp3bufFinal = mp3encoder.flush();
  if (mp3bufFinal.length > 0) {
    mp3Data.push(mp3bufFinal);
  }

  // 6. Create Blob from chunks
  const blob = new Blob(mp3Data, { type: 'audio/mp3' });
  const compressedFile = new File([blob], file.name.replace(/\.[^/.]+$/, "") + ".mp3", {
    type: 'audio/mp3',
    lastModified: Date.now(),
  });

  return compressedFile;
}
