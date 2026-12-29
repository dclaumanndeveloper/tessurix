// Paper that falls all the time over the page: what the react-confetti package gives.
import { type CanvasHTMLAttributes, createElement, type ReactElement, type Ref, useEffect, useImperativeHandle, useRef } from 'react'
import { inBrowser, useLast } from './hook-parts.js'

export type ConfettiShape = 0 | 1 | 2
interface Range {
  min: number
  max: number
}
export interface ConfettiPiece {
  context: CanvasRenderingContext2D
  x: number
  y: number
  w: number
  h: number
  radius: number
  vx: number
  vy: number
  /** 0 is a circle, 1 a square and 2 a strip. */
  shape: ConfettiShape
  angle: number
  angularSpin: number
  color: string
  rotateY: number
  rotationDirection: 1 | -1
}
export interface ConfettiOptions {
  width?: number | undefined
  height?: number | undefined
  numberOfPieces?: number | undefined
  friction?: number | undefined
  wind?: number | undefined
  gravity?: number | undefined
  initialVelocityX?: number | Range | undefined
  initialVelocityY?: number | Range | undefined
  colors?: string[] | undefined
  opacity?: number | undefined
  /** `false` lets the pieces that fall go away. */
  recycle?: boolean | undefined
  run?: boolean | undefined
  debug?: boolean | undefined
  frameRate?: number | undefined
  /** How the number of pieces grows. */
  tweenFunction?: ((time: number, from: number, to: number, duration: number) => number) | undefined
  tweenDuration?: number | undefined
  confettiSource?: { x: number; y: number; w: number; h: number } | undefined
  drawShape?: ((this: ConfettiPiece, context: CanvasRenderingContext2D) => void) | undefined
  onConfettiComplete?: ((confetti?: ConfettiHandle) => void) | undefined
}
export interface ConfettiHandle {
  canvas: HTMLCanvasElement
  context: CanvasRenderingContext2D
  options: ConfettiOptions
  reset(): void
  stop(): void
}
export interface ConfettiProps extends ConfettiOptions, Omit<CanvasHTMLAttributes<HTMLCanvasElement>, 'width' | 'height' | 'wind'> {
  ref?: Ref<HTMLCanvasElement | null> | undefined
}

const between = (min: number, max: number) => min + Math.random() * (max - min)
const within = (value: number | Range, low: (value: number) => number, high: number | undefined) => (typeof value === 'number' ? between(low(value), high ?? value) : between(value.min, value.max))
const paints = ['#f44336', '#e91e63', '#9c27b0', '#673ab7', '#3f51b5', '#2196f3', '#03a9f4', '#00bcd4', '#009688', '#4CAF50', '#8BC34A', '#CDDC39', '#FFEB3B', '#FFC107', '#FF9800', '#FF5722', '#795548']
const ease = (time: number, from: number, to: number, duration: number) => {
  const part = time / duration
  return from + (to - from) * (part < 0.5 ? 2 * part * part : 1 - 2 * (1 - part) ** 2)
}

export default function Confetti({
  width = inBrowser ? innerWidth : 300,
  height = inBrowser ? innerHeight : 200,
  numberOfPieces = 200,
  friction = 0.99,
  wind = 0,
  gravity = 0.1,
  initialVelocityX = 4,
  initialVelocityY = 10,
  colors = paints,
  opacity = 1,
  recycle = true,
  run = true,
  debug = false,
  frameRate,
  tweenFunction = ease,
  tweenDuration = 5000,
  confettiSource,
  drawShape,
  onConfettiComplete,
  style,
  ref,
  ...rest
}: ConfettiProps): ReactElement {
  const canvas = useRef<HTMLCanvasElement>(null)
  useImperativeHandle<HTMLCanvasElement | null, HTMLCanvasElement | null>(ref, () => canvas.current)
  const options = { width, height, numberOfPieces, friction, wind, gravity, initialVelocityX, initialVelocityY, colors, opacity, recycle, run, debug, frameRate, tweenFunction, tweenDuration, confettiSource, drawShape, onConfettiComplete }
  const last = useLast(options)
  const start = useRef<(recycled: boolean) => void>(undefined)

  useEffect(() => {
    const own = canvas.current
    const context = own?.getContext('2d')
    if (!own || !context) return
    let pieces: ConfettiPiece[] = []
    // How many came since the start, and the growth to the number of the page.
    let made = 0
    let goal = 0
    let grown = 0
    let from = 0
    let before = 0
    let frame = 0
    const make = (): ConfettiPiece => {
      const { colors, initialVelocityX, initialVelocityY, confettiSource: { x, y, w, h } = { x: 0, y: 0, w: own.width, h: 0 } } = last.current
      return {
        context,
        x: between(x, x + w),
        y: between(y, y + h),
        w: between(5, 20),
        h: between(5, 20),
        radius: between(5, 10),
        vx: within(initialVelocityX, (value) => -value, undefined),
        vy: within(initialVelocityY, (value) => -value, 0),
        shape: Math.floor(between(0, 3)) as ConfettiShape,
        angle: between(0, 2 * Math.PI),
        angularSpin: between(-0.2, 0.2),
        color: colors[Math.floor(Math.random() * colors.length)] ?? '',
        rotateY: Math.random(),
        rotationDirection: 1,
      }
    }
    const draw = (piece: ConfettiPiece, steps: number) => {
      const { gravity, wind, friction, opacity, drawShape } = last.current
      piece.x += piece.vx * steps
      piece.y += piece.vy * steps
      piece.vy = (piece.vy + gravity * steps) * friction ** steps
      piece.vx = (piece.vx + wind * steps) * friction ** steps
      if (Math.abs(piece.rotateY) >= 1 && piece.rotateY > 0 === piece.rotationDirection > 0) piece.rotationDirection = piece.rotationDirection > 0 ? -1 : 1
      piece.rotateY += 0.1 * piece.rotationDirection * steps
      piece.angle += piece.angularSpin
      context.save()
      context.translate(piece.x, piece.y)
      context.rotate(piece.angle)
      context.scale(1, piece.rotateY)
      context.rotate(piece.angle)
      context.beginPath()
      context.fillStyle = context.strokeStyle = piece.color
      context.globalAlpha = opacity
      context.lineCap = 'round'
      context.lineWidth = 2
      if (drawShape) drawShape.call(piece, context)
      else if (!piece.shape) {
        context.arc(0, 0, piece.radius, 0, 2 * Math.PI)
        context.fill()
      } else {
        const wide = piece.shape === 1 ? piece.w : piece.w / 3
        context.fillRect(-wide / 2, -piece.h / 2, wide, piece.h)
      }
      context.closePath()
      context.restore()
    }
    const handle: ConfettiHandle = {
      canvas: own,
      context,
      get options() {
        return last.current
      },
      reset() {
        made = goal = 0
        pieces = []
      },
      stop() {
        cancelAnimationFrame(frame)
        frame = 0
      },
    }
    const loop = (time: number) => {
      const { run, recycle, numberOfPieces, debug, frameRate, tweenFunction, tweenDuration, onConfettiComplete } = last.current
      frame = 0
      if (!run) return
      const passed = Math.min(time - before, 50)
      if (frameRate && passed < 1000 / frameRate) {
        frame = requestAnimationFrame(loop)
        return
      }
      before = time
      context.clearRect(0, 0, own.width, own.height)
      const count = pieces.length
      const active = recycle ? count : made
      if (active < numberOfPieces) {
        if (goal !== numberOfPieces) {
          grown = 0
          from = active
          goal = numberOfPieces
        }
        grown = Math.min(tweenDuration, Math.max(0, grown + passed))
        const more = Math.round(tweenFunction(grown, from, numberOfPieces, tweenDuration) - active)
        for (let i = 0; i < more; i++) pieces.push(make())
        made += Math.max(0, more)
      }
      if (debug) {
        context.font = '12px sans-serif'
        context.fillStyle = '#333'
        context.textAlign = 'right'
        context.fillText(`Particles: ${count}`, own.width - 10, own.height - 20)
      }
      pieces = pieces.flatMap((piece) => {
        draw(piece, passed / (1000 / 60))
        if (piece.y <= own.height && piece.y >= -100 && piece.x <= own.width + 100 && piece.x >= -100) return piece
        return recycle && active <= numberOfPieces ? make() : []
      })
      if (count > 0 || active < numberOfPieces) frame = requestAnimationFrame(loop)
      else if (made > 0) onConfettiComplete?.(handle)
    }
    start.current = (recycled) => {
      if (recycled) goal = pieces.length
      if (!frame) frame = requestAnimationFrame(loop)
    }
    return handle.stop
  }, [last])
  // It begins again when `run` or `recycle` becomes true.
  useEffect(() => {
    if (run) start.current?.(false)
  }, [run, numberOfPieces])
  useEffect(() => {
    if (recycle) start.current?.(true)
  }, [recycle])
  return createElement('canvas', { width, height, ...rest, ref: canvas, style: { zIndex: 2, position: 'absolute', pointerEvents: 'none', top: 0, left: 0, bottom: 0, right: 0, ...style } })
}
