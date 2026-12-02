ENTRY(_start)
PHDRS
{
  text PT_LOAD;
  data PT_LOAD;
  bss PT_LOAD;
}
SECTIONS
{
  . = 0x80003100;
  .init : { KEEP(*(.init)) } :text
  .text : { *(.text .text.*) } :text
  . = ALIGN(32);
  .rodata : { *(.rodata .rodata.* .sdata2 .sdata2.* .got2) } :data
  . = ALIGN(32);
  .data : { *(.data .data.* .sdata .sdata.* .got .got.* .data.rel.ro .data.rel.ro.*) } :data
  . = ALIGN(32);
  .bss (NOLOAD) : {
    __bss_start = .;
    *(.sbss .sbss.* .bss .bss.* COMMON)
    . = ALIGN(32);
    __bss_end = .;
  } :bss
  __heap_start = .;
  __stack_top = 0x81700000;
  __heap_end = 0x81600000;
  /DISCARD/ : { *(.comment) *(.eh_frame) *(.note*) }
}
