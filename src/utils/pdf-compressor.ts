import { jsPDF } from 'jspdf';

export interface CompressionResult {
  pdfBlob: Blob;
  originalSize: number;
  compressedSize: number;
  percentageSaved: number;
  totalPages: number;
  actualScale: number;
  actualQuality: number;
  attemptsNeeded: number;
}

export type ProgressCallback = (status: {
  phase: 'reading' | 'rendering' | 'compiling' | 'checking' | 'retrying' | 'done' | 'error';
  progress: number;
  message: string;
}) => void;

interface CompressionParams {
  scale: number;
  quality: number;
}

/**
 * Helper to compress a single PDF with given scale and quality
 */
async function compressWithParams(
  arrayBuffer: ArrayBuffer,
  scale: number,
  quality: number,
  onProgress: ProgressCallback,
  startProgress: number,
  endProgress: number
): Promise<{ blob: Blob; totalPages: number }> {
  // Dynamically import pdfjs-dist to avoid SSR errors
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

  onProgress({
    phase: 'reading',
    progress: startProgress + 1,
    message: 'Loading PDF document...',
  });

  const pdf = await pdfjs.getDocument({ data: new Uint8Array(arrayBuffer.slice(0)) }).promise;
  const totalPages = pdf.numPages;

  let doc: jsPDF | null = null;
  const totalSteps = totalPages;

  for (let i = 1; i <= totalPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });
    
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Failed to create canvas 2d context');
    }

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    // Draw white background (especially for transparent PDFs)
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, canvas.width, canvas.height);

    const stepProgress = startProgress + ((i - 0.5) / totalSteps) * (endProgress - startProgress - 5);
    onProgress({
      phase: 'rendering',
      progress: Math.round(stepProgress),
      message: `Rendering page ${i} of ${totalPages}...`,
    });

    await page.render({
      canvasContext: context,
      viewport: viewport,
      canvas: canvas,
    }).promise;

    const imgData = canvas.toDataURL('image/jpeg', quality);

    // Initialize jsPDF on the first page
    if (!doc) {
      doc = new jsPDF({
        orientation: viewport.width > viewport.height ? 'l' : 'p',
        unit: 'px',
        format: [viewport.width, viewport.height],
        compress: true,
      });
    } else {
      doc.addPage([viewport.width, viewport.height], viewport.width > viewport.height ? 'l' : 'p');
    }

    doc.addImage(imgData, 'JPEG', 0, 0, viewport.width, viewport.height, undefined, 'FAST');
    
    // Clean up canvas references immediately
    canvas.width = 0;
    canvas.height = 0;
  }

  if (!doc) {
    throw new Error('Failed to generate PDF document');
  }

  onProgress({
    phase: 'compiling',
    progress: endProgress - 3,
    message: 'Compiling PDF document...',
  });

  const outputArrayBuffer = doc.output('arraybuffer');
  const blob = new Blob([outputArrayBuffer], { type: 'application/pdf' });

  return {
    blob,
    totalPages,
  };
}

/**
 * Main compression function with adaptive size optimization targeting under 1MB
 */
export async function compressPdf(
  file: File,
  mode: 'auto' | 'low' | 'medium' | 'high' | 'custom',
  customParams: CompressionParams = { scale: 1.0, quality: 0.6 },
  targetSizeInMB: number = 1.0,
  onProgress: ProgressCallback
): Promise<CompressionResult> {
  const originalSize = file.size;
  const arrayBuffer = await file.arrayBuffer();

  let scale = 1.0;
  let quality = 0.6;
  const targetSize = targetSizeInMB * 1024 * 1024;

  // Determine starting parameters
  if (mode === 'custom') {
    scale = customParams.scale;
    quality = customParams.quality;
  } else if (mode === 'low') {
    scale = 1.5;
    quality = 0.8;
  } else if (mode === 'medium') {
    scale = 1.2;
    quality = 0.65;
  } else if (mode === 'high') {
    scale = 0.9;
    quality = 0.5;
  } else {
    // Mode is 'auto' (Target under targetSizeInMB)
    // We guess starting values based on file size and size/page heuristics if we could,
    // but initially we inspect pages. Let's do a fast inspection first.
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    const pdfInspect = await pdfjs.getDocument({ data: new Uint8Array(arrayBuffer.slice(0)) }).promise;
    const pageCount = pdfInspect.numPages;

    // Estimate based on page count
    if (pageCount <= 3) {
      scale = 1.6;
      quality = 0.85;
    } else if (pageCount <= 8) {
      scale = 1.3;
      quality = 0.75;
    } else if (pageCount <= 15) {
      scale = 1.1;
      quality = 0.65;
    } else {
      scale = 0.95;
      quality = 0.55;
    }
  }

  let attempts = 0;
  const maxAttempts = 3;
  let finalBlob: Blob | null = null;
  let pages = 0;

  while (attempts < maxAttempts) {
    attempts++;
    
    onProgress({
      phase: 'rendering',
      progress: 5 + (attempts - 1) * 30,
      message: `Compression attempt ${attempts}/${mode === 'auto' ? maxAttempts : 1} (Resolution: ${Math.round(scale * 100)}%, Quality: ${Math.round(quality * 100)}%)...`,
    });

    const startProgressRange = 5 + (attempts - 1) * 30;
    const endProgressRange = startProgressRange + 25;

    const result = await compressWithParams(
      arrayBuffer,
      scale,
      quality,
      onProgress,
      startProgressRange,
      endProgressRange
    );

    finalBlob = result.blob;
    pages = result.totalPages;

    // If not in auto mode, we only run 1 attempt
    if (mode !== 'auto') {
      break;
    }

    onProgress({
      phase: 'checking',
      progress: endProgressRange,
      message: `Analyzing compressed size: ${(finalBlob.size / 1024 / 1024).toFixed(2)} MB...`,
    });

    // Check if we met the target size goal
    if (finalBlob.size <= targetSize) {
      break;
    }

    // If still over target, adjust parameters for next attempt
    if (attempts < maxAttempts) {
      const overRatio = finalBlob.size / targetSize;
      
      onProgress({
        phase: 'retrying',
        progress: endProgressRange + 2,
        message: `Size is ${(finalBlob.size / 1024 / 1024).toFixed(2)} MB, which is over ${targetSizeInMB} MB. Readjusting settings...`,
      });

      // Simple adaptive reduction: reduce scale and quality proportionally to how much we are over,
      // but enforce strict minimum floors to protect legibility.
      const nextScale = overRatio > 2.0 
        ? Math.max(0.8, scale * 0.75) 
        : (overRatio > 1.3 ? Math.max(0.85, scale * 0.85) : Math.max(0.9, scale * 0.9));
      
      const nextQuality = overRatio > 2.0 
        ? Math.max(0.5, quality * 0.7) 
        : (overRatio > 1.3 ? Math.max(0.55, quality * 0.8) : Math.max(0.6, quality * 0.85));

      if (nextScale === scale && nextQuality === quality) {
        // We reached the absolute legibility floor, stopping loop to prevent rendering unreadable pages
        onProgress({
          phase: 'checking',
          progress: endProgressRange + 4,
          message: `Reached legibility limits. Stopping further reduction to keep text readable.`,
        });
        break;
      }

      scale = nextScale;
      quality = nextQuality;
      
      // Artificial delay so user can see what's happening
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
  }

  if (!finalBlob) {
    throw new Error('Compression failed');
  }

  const compressedSize = finalBlob.size;
  const percentageSaved = ((originalSize - compressedSize) / originalSize) * 100;

  onProgress({
    phase: 'done',
    progress: 100,
    message: `Compression finished! Saved ${percentageSaved.toFixed(1)}%.`,
  });

  return {
    pdfBlob: finalBlob,
    originalSize,
    compressedSize,
    percentageSaved: Math.max(0, percentageSaved),
    totalPages: pages,
    actualScale: scale,
    actualQuality: quality,
    attemptsNeeded: attempts,
  };
}
