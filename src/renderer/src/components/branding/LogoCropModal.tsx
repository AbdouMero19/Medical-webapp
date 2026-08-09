import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent
} from 'react'
import { RotateCcw } from 'lucide-react'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

const STAGE_WIDTH = 480
const STAGE_HEIGHT = 320
const MIN_CROP_SIZE = 56
const OUTPUT_MAX_SIZE = 640

type CropRect = { x: number; y: number; width: number; height: number }
type ResizeDirection = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'

const resizeHandles: Array<{ direction: ResizeDirection; label: string }> = [
  { direction: 'nw', label: 'Redimensionner depuis le coin supérieur gauche' },
  { direction: 'n', label: 'Redimensionner depuis le côté supérieur' },
  { direction: 'ne', label: 'Redimensionner depuis le coin supérieur droit' },
  { direction: 'e', label: 'Redimensionner depuis le côté droit' },
  { direction: 'se', label: 'Redimensionner depuis le coin inférieur droit' },
  { direction: 's', label: 'Redimensionner depuis le côté inférieur' },
  { direction: 'sw', label: 'Redimensionner depuis le coin inférieur gauche' },
  { direction: 'w', label: 'Redimensionner depuis le côté gauche' }
]

function imageMetrics(image: HTMLImageElement, zoom: number, offsetX: number, offsetY: number) {
  const baseScale = Math.min(
    (STAGE_WIDTH - 24) / image.naturalWidth,
    (STAGE_HEIGHT - 24) / image.naturalHeight
  )
  const scale = baseScale * zoom
  const width = image.naturalWidth * scale
  const height = image.naturalHeight * scale
  return {
    width,
    height,
    left: (STAGE_WIDTH - width) / 2 + offsetX,
    top: (STAGE_HEIGHT - height) / 2 + offsetY
  }
}

function initialCrop(image: HTMLImageElement): CropRect {
  const metrics = imageMetrics(image, 1, 0, 0)
  return {
    x: metrics.left,
    y: metrics.top,
    width: metrics.width,
    height: metrics.height
  }
}

function drawStage(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  zoom: number,
  offsetX: number,
  offsetY: number
) {
  context.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT)
  const metrics = imageMetrics(image, zoom, offsetX, offsetY)
  context.drawImage(image, metrics.left, metrics.top, metrics.width, metrics.height)
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.max(minimum, Math.min(maximum, value))
}

function backgroundColorFromEdges(data: Uint8ClampedArray, width: number, height: number) {
  const buckets = new Map<string, { count: number; red: number; green: number; blue: number }>()
  const sample = (x: number, y: number) => {
    const offset = (y * width + x) * 4
    if (data[offset + 3] < 20) return
    const red = data[offset]
    const green = data[offset + 1]
    const blue = data[offset + 2]
    const key = `${red >> 4}-${green >> 4}-${blue >> 4}`
    const bucket = buckets.get(key) || { count: 0, red: 0, green: 0, blue: 0 }
    bucket.count += 1
    bucket.red += red
    bucket.green += green
    bucket.blue += blue
    buckets.set(key, bucket)
  }

  const step = Math.max(1, Math.floor(Math.max(width, height) / 80))
  for (let x = 0; x < width; x += step) {
    sample(x, 0)
    sample(x, height - 1)
  }
  for (let y = 0; y < height; y += step) {
    sample(0, y)
    sample(width - 1, y)
  }

  const background = [...buckets.values()].sort((first, second) => second.count - first.count)[0]
  if (!background || background.count < 4) return null
  return {
    red: background.red / background.count,
    green: background.green / background.count,
    blue: background.blue / background.count
  }
}

function removeConnectedBackground(context: CanvasRenderingContext2D, width: number, height: number) {
  const imageData = context.getImageData(0, 0, width, height)
  const { data } = imageData
  const background = backgroundColorFromEdges(data, width, height)
  if (!background) return

  const total = width * height
  const visited = new Uint8Array(total)
  const queue = new Int32Array(total)
  let head = 0
  let tail = 0

  const distance = (pixel: number) => {
    const offset = pixel * 4
    const red = data[offset] - background.red
    const green = data[offset + 1] - background.green
    const blue = data[offset + 2] - background.blue
    return Math.sqrt(red * red + green * green + blue * blue)
  }
  const enqueue = (pixel: number) => {
    if (visited[pixel]) return
    const alpha = data[pixel * 4 + 3]
    if (alpha >= 20 && distance(pixel) > 78) return
    visited[pixel] = 1
    queue[tail++] = pixel
  }

  for (let x = 0; x < width; x += 1) {
    enqueue(x)
    enqueue((height - 1) * width + x)
  }
  for (let y = 0; y < height; y += 1) {
    enqueue(y * width)
    enqueue(y * width + width - 1)
  }

  while (head < tail) {
    const pixel = queue[head++]
    const x = pixel % width
    const y = Math.floor(pixel / width)
    const offset = pixel * 4
    const colorDistance = distance(pixel)
    if (data[offset + 3] < 20 || colorDistance <= 36) {
      data[offset + 3] = 0
    } else {
      data[offset + 3] = Math.round(data[offset + 3] * ((colorDistance - 36) / 42))
    }
    if (x > 0) enqueue(pixel - 1)
    if (x < width - 1) enqueue(pixel + 1)
    if (y > 0) enqueue(pixel - width)
    if (y < height - 1) enqueue(pixel + width)
  }

  context.putImageData(imageData, 0, 0)
}

export function LogoCropModal({
  source,
  onCancel,
  onConfirm
}: {
  source: string | null
  onCancel: () => void
  onConfirm: (dataUrl: string) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const imageRef = useRef<HTMLImageElement | null>(null)
  const imageDragRef = useRef<{
    pointerId: number
    clientX: number
    clientY: number
    offsetX: number
    offsetY: number
  } | null>(null)
  const resizeRef = useRef<{
    pointerId: number
    direction: ResizeDirection
    clientX: number
    clientY: number
    crop: CropRect
  } | null>(null)
  const [zoom, setZoom] = useState(1)
  const [offsetX, setOffsetX] = useState(0)
  const [offsetY, setOffsetY] = useState(0)
  const [crop, setCrop] = useState<CropRect>({ x: 80, y: 40, width: 320, height: 240 })
  const [ready, setReady] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [resizing, setResizing] = useState(false)
  const [removeBackground, setRemoveBackground] = useState(true)

  useEffect(() => {
    if (!source) return
    setZoom(1)
    setOffsetX(0)
    setOffsetY(0)
    setReady(false)
    setDragging(false)
    setResizing(false)
    setRemoveBackground(true)
    imageDragRef.current = null
    resizeRef.current = null
    const image = new Image()
    image.onload = () => {
      imageRef.current = image
      setCrop(initialCrop(image))
      setReady(true)
    }
    image.src = source
  }, [source])

  useEffect(() => {
    const canvas = canvasRef.current
    const image = imageRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !image || !context || !ready) return
    drawStage(context, image, zoom, offsetX, offsetY)
  }, [offsetX, offsetY, ready, zoom])

  const stageScale = (element: HTMLElement) => STAGE_WIDTH / element.getBoundingClientRect().width

  const startImageDrag = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!ready || !imageRef.current) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    imageDragRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      offsetX,
      offsetY
    }
    setDragging(true)
  }

  const moveImage = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const start = imageDragRef.current
    if (!start || start.pointerId !== event.pointerId) return
    event.preventDefault()
    const scale = stageScale(event.currentTarget)
    setOffsetX(start.offsetX + (event.clientX - start.clientX) * scale)
    setOffsetY(start.offsetY + (event.clientY - start.clientY) * scale)
  }

  const stopImageDrag = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (imageDragRef.current?.pointerId !== event.pointerId) return
    imageDragRef.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const startResize = (event: ReactPointerEvent<HTMLButtonElement>, direction: ResizeDirection) => {
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    resizeRef.current = {
      pointerId: event.pointerId,
      direction,
      clientX: event.clientX,
      clientY: event.clientY,
      crop
    }
    setResizing(true)
  }

  const moveResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const start = resizeRef.current
    if (!start || start.pointerId !== event.pointerId) return
    event.preventDefault()
    event.stopPropagation()
    const stage = event.currentTarget.closest('.logo-cropper__stage') as HTMLElement
    const scale = stageScale(stage)
    const deltaX = (event.clientX - start.clientX) * scale
    const deltaY = (event.clientY - start.clientY) * scale
    const right = start.crop.x + start.crop.width
    const bottom = start.crop.y + start.crop.height
    let next = { ...start.crop }

    if (start.direction.includes('w')) {
      next.x = clamp(start.crop.x + deltaX, 0, right - MIN_CROP_SIZE)
      next.width = right - next.x
    }
    if (start.direction.includes('e')) {
      next.width = clamp(start.crop.width + deltaX, MIN_CROP_SIZE, STAGE_WIDTH - start.crop.x)
    }
    if (start.direction.includes('n')) {
      next.y = clamp(start.crop.y + deltaY, 0, bottom - MIN_CROP_SIZE)
      next.height = bottom - next.y
    }
    if (start.direction.includes('s')) {
      next.height = clamp(start.crop.height + deltaY, MIN_CROP_SIZE, STAGE_HEIGHT - start.crop.y)
    }
    setCrop(next)
  }

  const stopResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (resizeRef.current?.pointerId !== event.pointerId) return
    resizeRef.current = null
    setResizing(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const resetImage = () => {
    const image = imageRef.current
    if (!image) return
    imageDragRef.current = null
    resizeRef.current = null
    setZoom(1)
    setOffsetX(0)
    setOffsetY(0)
    setCrop(initialCrop(image))
    setDragging(false)
    setResizing(false)
    setRemoveBackground(true)
  }

  const confirm = () => {
    const image = imageRef.current
    if (!image) return
    const aspectRatio = crop.width / crop.height
    const outputWidth = aspectRatio >= 1
      ? OUTPUT_MAX_SIZE
      : Math.max(64, Math.round(OUTPUT_MAX_SIZE * aspectRatio))
    const outputHeight = aspectRatio >= 1
      ? Math.max(64, Math.round(OUTPUT_MAX_SIZE / aspectRatio))
      : OUTPUT_MAX_SIZE
    const canvas = document.createElement('canvas')
    canvas.width = outputWidth
    canvas.height = outputHeight
    const context = canvas.getContext('2d')
    if (!context) return

    const metrics = imageMetrics(image, zoom, offsetX, offsetY)
    const scaleX = outputWidth / crop.width
    const scaleY = outputHeight / crop.height
    context.drawImage(
      image,
      (metrics.left - crop.x) * scaleX,
      (metrics.top - crop.y) * scaleY,
      metrics.width * scaleX,
      metrics.height * scaleY
    )
    if (removeBackground) removeConnectedBackground(context, outputWidth, outputHeight)
    onConfirm(canvas.toDataURL('image/png'))
  }

  const cropStyle = {
    '--crop-left': `${(crop.x / STAGE_WIDTH) * 100}%`,
    '--crop-top': `${(crop.y / STAGE_HEIGHT) * 100}%`,
    '--crop-width': `${(crop.width / STAGE_WIDTH) * 100}%`,
    '--crop-height': `${(crop.height / STAGE_HEIGHT) * 100}%`
  } as CSSProperties

  return (
    <Modal
      open={Boolean(source)}
      onClose={onCancel}
      title="Recadrer le logo"
      description="Déplacez l’image, puis ajustez librement les côtés ou les coins du cadre."
      size="sm"
      footer={(
        <>
          <Button type="button" variant="ghost" onClick={onCancel}>Annuler</Button>
          <Button type="button" variant="secondary" icon={<RotateCcw size={15} />} onClick={resetImage} disabled={!ready}>
            Réinitialiser l’image
          </Button>
          <Button type="button" onClick={confirm} disabled={!ready}>Utiliser ce cadrage</Button>
        </>
      )}
    >
      <div className="logo-cropper">
        <div className={`logo-cropper__stage ${dragging ? 'is-dragging' : ''} ${resizing ? 'is-resizing' : ''}`}>
          <canvas
            ref={canvasRef}
            width={STAGE_WIDTH}
            height={STAGE_HEIGHT}
            aria-label="Aperçu du recadrage. Faites glisser l’image pour la repositionner."
            onPointerDown={startImageDrag}
            onPointerMove={moveImage}
            onPointerUp={stopImageDrag}
            onPointerCancel={stopImageDrag}
            onLostPointerCapture={stopImageDrag}
          />
          <div className="logo-cropper__frame" style={cropStyle}>
            {resizeHandles.map(({ direction, label }) => (
              <button
                key={direction}
                type="button"
                className={`logo-cropper__handle logo-cropper__handle--${direction}`}
                aria-label={label}
                onPointerDown={(event) => startResize(event, direction)}
                onPointerMove={moveResize}
                onPointerUp={stopResize}
                onPointerCancel={stopResize}
                onLostPointerCapture={stopResize}
              />
            ))}
          </div>
        </div>
        <p className="logo-cropper__hint">Glissez l’image pour la déplacer. Utilisez les poignées pour modifier la largeur et la hauteur.</p>
        <label>
          <span>Zoom</span>
          <input type="range" min="1" max="3" step="0.02" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} />
        </label>
        <label className="logo-cropper__background-option">
          <input type="checkbox" checked={removeBackground} onChange={(event) => setRemoveBackground(event.target.checked)} />
          <span>
            Retirer automatiquement l’arrière-plan uni
            <small>Fonctionne hors ligne. Désactivez cette option si le logo contient volontairement cette couleur.</small>
          </span>
        </label>
      </div>
    </Modal>
  )
}
