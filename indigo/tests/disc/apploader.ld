ENTRY(apploader_entry)
PHDRS { all PT_LOAD; }
SECTIONS {
  . = 0x81200000;
  .init : { KEEP(*(.init)) } :all
  .text : { *(.text .text.*) } :all
  .rodata : { *(.rodata .rodata.* .sdata2 .sdata2.*) } :all
  .data : { *(.data .data.* .sdata .sdata.*) } :all
  .bss : { *(.sbss .sbss.* .bss .bss.* COMMON) } :all
  /DISCARD/ : { *(.comment) *(.eh_frame) *(.note*) }
}
