export const MAX_BREAKDOWN_PHOTOS = 3
const MAX_DIMENSION = 1280
const TARGET_MAX_BYTES = 300 * 1024

/**
 * Découpe une sélection de fichiers selon les emplacements restants.
 */
export function partitionPhotoFiles(
  rawFiles,
  currentCount,
  maxPhotos = MAX_BREAKDOWN_PHOTOS,
) {
  const files = Array.from(rawFiles || [])
  const remaining = Math.max(0, maxPhotos - currentCount)
  if (remaining === 0) {
    return { filesToProcess: [], truncated: files.length > 0, remaining: 0 }
  }
  return {
    filesToProcess: files.slice(0, remaining),
    truncated: files.length > remaining,
    remaining,
  }
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error(`Impossible de lire l’image « ${file.name} ».`))
    }
    img.src = objectUrl
  })
}

function canvasToBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Échec de la compression de l’image.'))
          return
        }
        resolve(blob)
      },
      'image/jpeg',
      quality,
    )
  })
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('Impossible de générer l’aperçu.'))
    reader.readAsDataURL(blob)
  })
}

/**
 * Compresse une image côté client jusqu'à 1280px max et environ 300 Ko.
 */
export async function compressImageFile(file) {
  if (!file || !file.type || !file.type.startsWith('image/')) {
    throw new Error(
      `Le fichier « ${file?.name || 'inconnu'} » n’est pas une image valide.`,
    )
  }

  const img = await loadImageElement(file)
  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height))
  const width = Math.max(1, Math.round(img.width * scale))
  const height = Math.max(1, Math.round(img.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0, width, height)

  const qualities = [0.85, 0.72, 0.58, 0.45, 0.34]
  let selectedBlob = null

  for (const quality of qualities) {
    const blob = await canvasToBlob(canvas, quality)
    selectedBlob = blob
    if (blob.size <= TARGET_MAX_BYTES) {
      break
    }
  }

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo'
  const compressedFile = new File([selectedBlob], `${baseName}.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  })
  const previewUrl = await blobToDataUrl(selectedBlob)

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    file: compressedFile,
    previewUrl,
    name: compressedFile.name,
    sizeKB: Math.max(1, Math.round(compressedFile.size / 1024)),
  }
}
