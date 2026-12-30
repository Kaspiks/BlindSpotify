# frozen_string_literal: true

class CustomFormBuilder < SimpleForm::FormBuilder
  # Default wrapper: label, input, hint and error stacked (see config/initializers/simple_form.rb)
  def input(attribute_name, options = {}, &block)
    options[:wrapper] ||= :vertical
    options[:input_html] = { class: "field-input" }.merge(options[:input_html] || {})
    super(attribute_name, options, &block)
  end

  def submit(value = nil, options = {})
    options[:class] = ["btn btn-primary btn-block", options[:class]].compact.join(" ")
    super(value || submit_default_value, options)
  end
end
