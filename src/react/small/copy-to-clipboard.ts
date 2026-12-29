// A button that copies a text: the component of the react-copy-to-clipboard package.
import { Children, cloneElement, PureComponent, type MouseEvent, type ReactElement, type ReactNode } from 'react'
import copy, { type Options as CopyOptions } from '../../small/copy-to-clipboard-classic.js'

export type Options = Pick<CopyOptions, 'debug' | 'message' | 'format'>
export interface Props {
  children?: ReactNode
  text: string
  onCopy?(text: string, result: boolean): void
  options?: Options | undefined
}
export class CopyToClipboard extends PureComponent<Props> {
  onClick = (event: MouseEvent): void => {
    const { text, onCopy, children, options } = this.props
    const child = Children.only(children) as ReactElement<{ onClick?: unknown }>
    const result = copy(text, options)
    onCopy?.(text, result)
    if (typeof child.props.onClick === 'function') child.props.onClick(event)
  }
  override render(): ReactNode {
    const { text: _text, onCopy: _onCopy, options: _options, children, ...props } = this.props
    return cloneElement(Children.only(children) as ReactElement<{ onClick?: unknown }>, { ...props, onClick: this.onClick })
  }
}
export default CopyToClipboard
