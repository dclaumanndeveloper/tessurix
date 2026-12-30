// The fields of the forms: masks, colors, dates, the cut of an image, and Formik. The code of each package is a module of small/, with its names.
import { each, inReact, main, names, small, wholeOfTable } from './next-small.mjs'

const format = inReact('number-format')
const colors = inReact('colorful')
const mask = small('imask')
const crop = inReact('image-crop')
const easy = inReact('easy-crop')
const formik = inReact('formik')
const dates = inReact('datepicker')
const spaces = 'Hsl Hsv Oklab Oklch Rgb'
const pickers = `Hex HexAlpha ${spaces.replace(/\w+/g, (name) => `${name} ${name}String ${name}a ${name}aString`)}`.replace(/\w+/g, (name) => name + 'ColorPicker')
const colorsOf = spaces.replace(/\w+/g, (name) => `${name}Color ${name}aColor`)
const classesOfMask = 'ChangeDetails ChunksTailDetails HTMLContenteditableMaskElement HTMLInputMaskElement HTMLMaskElement InputMask MaskElement Masked MaskedDate MaskedDynamic MaskedEnum MaskedFunction MaskedNumber MaskedPattern MaskedRange MaskedRegExp PatternFixedDefinition PatternInputDefinition RepeatBlock'
const typesOfMask =
  'AllFactoryStaticOpts AppendFlags AppendTail BlockExtraOptions BlockPosData ChangeDetailsOptions ChunksTailState DateMaskType Definitions Direction DynamicMaskType EventHandlers ExtendFactoryArgOptions ExtractFlags FactoryArg FactoryConstructorOpts FactoryConstructorReturnMasked FactoryInstanceOpts FactoryInstanceReturnMasked FactoryOpts FactoryReturnMasked FactoryStaticOpts FactoryStaticReturnMasked InputElement InputMaskElement MaskedDateOptions MaskedDynamicOptions MaskedDynamicState MaskedEnumOptions MaskedFunctionOptions MaskedNumberOptions MaskedOptions MaskedPatternOptions MaskedPatternState MaskedRangeOptions MaskedRegExpOptions MaskedState NormalizedOpts PatternBlock PatternFixedDefinitionOptions PatternInputDefinitionOptions PatternInputDefinitionState RepeatBlockExtraOptions RepeatBlockOptions Selection TailDetails UpdateOpts'
const masks = main(mask, `${classesOfMask} ${typesOfMask} DIRECTION PIPE_TYPE createMask createPipe forceDirection normalizeOpts pipe`)
const cuts = 'Crop Ords PercentCrop PixelCrop ReactCrop ReactCropProps ReactCropState XOrds XYOrds YOrds areCropsEqual centerCrop clamp cls convertToPercentCrop convertToPixelCrop defaultCrop makeAspectCrop'

export const fieldsOwn = {
  'react-number-format': names(
    format,
    'ChangeMeta InputAttributes NumberFormatBase NumberFormatBaseProps NumberFormatValues NumericFormat NumericFormatProps OnValueChange PatternFormat PatternFormatProps SourceInfo getNumericCaretBoundary getPatternCaretBoundary numericFormatter patternFormatter removeNumericFormat removePatternFormat useNumericFormat usePatternFormat',
  ),
  'react-colorful': names(colors, `${pickers} ${colorsOf} HexColorInput setNonce`),
  imask: masks,
  'imask/esm': masks,
  'react-imask': names(inReact('imask'), 'IMask IMaskInput IMaskMixin useIMask'),
  'react-datepicker': main(dates, 'CalendarContainer DatePicker DatePickerProps ReactDatePickerCustomDayNameProps ReactDatePickerCustomHeaderProps getDefaultLocale registerLocale setDefaultLocale'),
  // All of them have the same rules: in the ones of CSS Modules, each name is :global.
  ...each('.css .min.css -cssmodules.css -cssmodules.min.css .module.css -min.module.css', (end) => [['react-datepicker/dist/react-datepicker' + end, { '': ['@tessurix/react/datepicker.css'] }]]),
  'react-image-crop': names(crop, cuts + ' Point ResizeOptions cropToCanvas cropToImg getCropAnchor getCropHandle nudgeCropHandle resizeCropFromAnchor'),
  'react-image-crop/dist/ReactCrop.css': { '': ['@tessurix/react/image-crop.css'] },
  'react-easy-crop': main(easy, 'Area CropperInteraction CropperInteractionSource CropperProps MediaSize Point Size VideoSrc getInitialCropFromCroppedAreaPercentages getInitialCropFromCroppedAreaPixels'),
  'react-easy-crop/react-easy-crop.css': { '': ['@tessurix/react/easy-crop.css'] },
  formik: names(
    formik,
    'ArrayHelpers ComponentDecorator CompositeComponent ErrorMessage ErrorMessageProps FastField FastFieldAttributes FastFieldConfig FastFieldProps Field FieldArray FieldArrayConfig FieldArrayRenderProps FieldAttributes FieldConfig FieldHelperProps FieldHookConfig FieldInputProps FieldMetaProps FieldProps FieldValidator Form Formik FormikBag FormikComputedProps FormikConfig FormikConsumer FormikContext FormikContextType FormikErrors FormikFormProps FormikHandlers FormikHelpers FormikProps FormikProvider FormikRegistration FormikSharedConfig FormikState FormikTouched FormikValues GenericFieldHTMLAttributes InferableComponentDecorator InjectedFormikProps SharedRenderProps WithFormikConfig connect getActiveElement getIn insert isEmptyArray isEmptyChildren isFunction isInputEvent isInteger isNaN isObject isPromise isString move prepareDataForValidation replace setIn setNestedObjectValues swap useField useFormik useFormikContext validateYupSchema withFormik yupToFormErrors',
  ),
}

/** The older versions that had other names. */
export const fieldsClassics = {
  // ReactCrop was also what the package gives without a name.
  'react-image-crop': [[/^\D*1[01]\b/, { default: [crop, 'ReactCrop'], ...names(crop, cuts) }]],
}

/** The first version with the names of today. */
export const fieldsSince = { 'react-number-format': 5, 'react-colorful': 5, imask: 7, 'react-imask': 7, 'react-datepicker': 7, 'react-image-crop': 10, 'react-easy-crop': 5, formik: 2 }
/** A mask that one makes goes to the other. */
export const fieldsTogether = [['imask', 'react-imask']]
export const fieldsWhole = wholeOfTable(fieldsOwn)
/** @import 'react-datepicker/dist/react-datepicker.css' in a file of CSS: the package, and its sheet. */
export const sheetsOfFields = Object.fromEntries(Object.entries(fieldsOwn).flatMap(([spec, table]) => (table[''] ? [[spec, table[''][0]]] : [])))
