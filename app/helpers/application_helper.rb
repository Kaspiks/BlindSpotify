module ApplicationHelper
  include IconHelper
  include FormHelper

  def room_share_full_url(room)
    path = room_join_path(room.code)
    request.base_url + path
  end

  # QR code that opens the room's join page on a phone.
  def room_join_qr_svg(room)
    RQRCode::QRCode.new(room_share_full_url(room)).as_svg(viewbox: true, use_path: true, module_size: 4)
  end

  def sortable(column, label:, sort_param: :sort, direction_param: :direction)
    options = params.to_unsafe_h.except(:controller, :action)
    is_column_sorted = options[sort_param] == column.to_s
    direction = is_column_sorted && options[direction_param] == 'asc' ? 'desc' : 'asc'
    reset_sort = is_column_sorted && options[direction_param] == 'desc'

    url_params = options.merge(
      sort_param => reset_sort ? nil : column,
      direction_param => reset_sort ? nil : direction
    )

    link_to(url_params, class: 'table__sortable-link') do
      concat tag.span(label)

      if is_column_sorted
        sort_icon_name = direction == 'asc' ? 'chevron-up' : 'chevron-down'
        sort_icon = icon(sort_icon_name, types: %w[text-left lg bold])

        concat tag.span(sort_icon)
      end
    end
  end

  def message_list(errors, default_message: nil)
    return default_message if errors.blank?

    safe_join(errors.map { |e| tag.div(e.respond_to?(:message) ? e.message : e.to_s) })
  end
end
